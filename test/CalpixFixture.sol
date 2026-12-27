// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {ebool, euint64, euint128, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {ConfidentialToken} from "../src/mocks/ConfidentialToken.sol";
import {MockPriceFeed} from "./mocks/MockPriceFeed.sol";
import {TokenWithDecimals} from "./mocks/TokenWithDecimals.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";
import {Vm} from "forge-std/Vm.sol";
import {console2} from "forge-std/console2.sol";

abstract contract CalpixFixture is TestFhevm {
    uint64 constant BNB = 1e6;
    uint64 constant USD = 1e6;
    uint64 constant PRINCIPAL = 10_000 * USD;
    uint64 constant INIT_BPS = 17_400;
    uint64 constant CALL_BPS = 15_300;
    uint64 constant LIQ_BPS = 14_300;
    uint32 constant CURE = 12 hours;
    uint16 constant PENALTY_BPS = 500;
    uint32 constant TERM = 30 days;
    uint64 principal = PRINCIPAL;
    uint64 fee;
    uint64 totalCap = type(uint64).max;
    address loanToken;

    CalpixEscrow escrow;
    ConfidentialToken cBNB;
    ConfidentialToken cUSD;
    ConfidentialToken other;
    TokenWithDecimals wide;
    TokenWithDecimals huge;
    MockPriceFeed feed;
    Account lender;
    Account borrower;
    Account auditor;
    Account stranger;
    Account opener;
    Account secondLender;

    function setUp() public virtual override {
        super.setUp();
        lender = makeAccount("lender");
        borrower = makeAccount("borrower");
        auditor = makeAccount("auditor");
        stranger = makeAccount("stranger");
        secondLender = makeAccount("secondLender");
        opener = lender;

        cBNB = new ConfidentialToken("Confidential BNB", "cBNB");
        cUSD = new ConfidentialToken("Confidential USD", "cUSD");
        other = new ConfidentialToken("Other USD", "oUSD");
        wide = new TokenWithDecimals("cBNB8", 8);
        huge = new TokenWithDecimals("c12", 12);
        address[] memory tokens = new address[](5);
        (tokens[0], tokens[1], tokens[2]) = (address(cBNB), address(cUSD), address(other));
        (tokens[3], tokens[4]) = (address(wide), address(huge));
        loanToken = address(cUSD);
        escrow = new CalpixEscrow(tokens);
        feed = new MockPriceFeed(8, 600e8);

        cBNB.mint(borrower.addr, 100 * BNB);
        cUSD.mint(lender.addr, 50_000 * USD);
        cUSD.mint(borrower.addr, 1_000 * USD);

        vm.prank(borrower.addr);
        cBNB.setOperator(address(escrow), type(uint48).max);
        vm.prank(borrower.addr);
        cUSD.setOperator(address(escrow), type(uint48).max);
        vm.prank(lender.addr);
        cUSD.setOperator(address(escrow), type(uint48).max);
        cUSD.mint(secondLender.addr, 50_000 * USD);
        vm.prank(secondLender.addr);
        cUSD.setOperator(address(escrow), type(uint48).max);
    }

    function _open(uint64 initBps, uint64 callBps, uint64 liqBps) internal returns (uint256 id) {
        EncryptedInput memory e = _enc(initBps, callBps, liqBps);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: auditor.addr,
            auditorUntil: uint64(block.timestamp + 30 days),
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(opener.addr);
        id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
        bytes32 termsHash = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        escrow.accept(id, termsHash);
    }

    function _enc(uint64 initBps, uint64 callBps, uint64 liqBps) internal returns (EncryptedInput memory) {
        TypedValue[] memory v = new TypedValue[](6);
        v[0] = tvUint64(principal);
        v[1] = tvUint64(fee);
        v[2] = tvUint64(initBps);
        v[3] = tvUint64(callBps);
        v[4] = tvUint64(liqBps);
        v[5] = tvUint64(totalCap);
        return encryptValues(v, address(escrow), opener.addr);
    }

    function _settleClose(uint256 id) internal {
        (, ebool handle) = escrow.closingOf(id);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(handle);
        escrow.settleClose(id, result, proof);
    }

    function _auditor(uint256 id) internal view returns (address, uint64, address, uint64) {
        CalpixEscrow.Auditor memory au = escrow.auditorOf(id);
        return (au.account, au.until, au.proposed, au.proposedUntil);
    }

    function _open() internal returns (uint256) {
        return _open(INIT_BPS, CALL_BPS, LIQ_BPS);
    }

    function _post(uint256 id, uint64 amount) internal {
        (externalEuint64 h, bytes memory proof) = encryptUint64(amount, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.postCollateral(id, h, proof);
    }

    function _withdraw(uint256 id, uint64 amount) internal {
        (externalEuint64 h, bytes memory proof) = encryptUint64(amount, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.withdrawCollateral(id, h, proof);
    }

    function _repay(uint256 id, uint64 amount) internal {
        (externalEuint64 h, bytes memory proof) = encryptUint64(amount, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.repay(id, h, proof);
    }

    function _active(uint256 collateral) internal returns (uint256 id) {
        id = _open();
        _post(id, uint64(collateral));
        vm.prank(borrower.addr);
        escrow.draw(id);
    }

    function _settle(uint256 id) internal {
        (uint64 seizing, ebool handle) = escrow.seizingOf(id);
        if (seizing != 0 && vm.getBlockTimestamp() <= seizing + escrow.REQUEST_TTL()) {
            (bool short, bytes memory seizeProof) = decryptPublicWithSignatures(handle);
            escrow.settleSeize(id, short, seizeProof);
            return;
        }
        (,, uint64 publishedAt) = escrow.pendingOf(id, lender.addr);
        _settleOf(id, publishedAt == 0 ? borrower.addr : lender.addr);
    }

    function _settleOf(uint256 id, address requester) internal {
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id, requester));
        escrow.settle(id, requester, result, proof);
    }

    function _check(uint256 id, CalpixEscrow.Check kind) internal {
        _requestAndPublish(id, kind);
        _settle(id);
    }

    function _requestAndPublish(uint256 id, CalpixEscrow.Check kind) internal {
        vm.prank(lender.addr);
        escrow.requestCheck(id, kind);
        vm.prank(lender.addr);
        escrow.publish(id);
    }

    function _publicBit(uint256 id) internal view returns (bool) {
        return IACL(getCoprocessorConfig(address(escrow)).ACLAddress)
            .isAllowedForDecryption(ebool.unwrap(escrow.pendingResult(id, lender.addr)));
    }

    function _privateBit(uint256 id, Account memory who) internal returns (bool) {
        return decrypt(escrow.pendingResult(id, lender.addr), address(escrow), who.key);
    }

    function _collateral(uint256 id, Account memory who) internal returns (uint64) {
        return decrypt(escrow.collateralOf(id), address(escrow), who.key);
    }

    function _debt(uint256 id, Account memory who) internal returns (uint64) {
        return decrypt(escrow.debtOf(id), address(escrow), who.key);
    }

    function _canRead(euint64 handle, address who) internal view returns (bool) {
        return IACL(getCoprocessorConfig(address(escrow)).ACLAddress).isAllowed(euint64.unwrap(handle), who);
    }

    function _balance(ConfidentialToken token, Account memory who) internal returns (uint64) {
        return decrypt(token.confidentialBalanceOf(who.addr), address(token), who.key);
    }

    function _openWith(address collateral, uint8 expectRevert) internal returns (uint256 id) {
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: collateral,
            debtToken: loanToken,
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        if (expectRevert == 1) vm.expectRevert(CalpixEscrow.InvalidTerms.selector);
        id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
    }

    function _activeFrom(Account memory who, uint64 cap) internal returns (uint256 id) {
        opener = who;
        totalCap = cap;
        id = _open();
        opener = lender;
        totalCap = type(uint64).max;
        _post(id, 30 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);
    }

    function _checkAs(uint256 id, Account memory who) internal {
        vm.prank(who.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(who.addr);
        escrow.publish(id);
        _settleOf(id, who.addr);
    }

    function _owed() internal returns (uint128) {
        return decrypt(escrow.owedOf(borrower.addr, address(cUSD)), address(escrow), borrower.key);
    }

    function _spendBudget(uint256 id, Account memory who, uint256 n) internal {
        for (uint256 i = 0; i < n; i++) {
            vm.prank(who.addr);
            escrow.requestCheck(id, CalpixEscrow.Check.Call);
        }
    }
}
