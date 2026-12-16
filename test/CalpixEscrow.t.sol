// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {ConfidentialToken} from "../src/mocks/ConfidentialToken.sol";
import {MockPriceFeed} from "./mocks/MockPriceFeed.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";

contract CalpixEscrowTest is TestFhevm {
    uint64 constant BNB = 1e6;
    uint64 constant USD = 1e6;
    uint64 constant PRINCIPAL = 10_000 * USD;
    uint64 constant INIT_BPS = 17_400;
    uint64 constant CALL_BPS = 15_300;
    uint64 constant LIQ_BPS = 14_300;
    uint32 constant CURE = 12 hours;
    uint16 constant PENALTY_BPS = 500;

    CalpixEscrow escrow;
    ConfidentialToken cBNB;
    ConfidentialToken cUSD;
    MockPriceFeed feed;
    Account lender;
    Account borrower;
    Account auditor;
    Account stranger;

    function setUp() public override {
        super.setUp();
        lender = makeAccount("lender");
        borrower = makeAccount("borrower");
        auditor = makeAccount("auditor");
        stranger = makeAccount("stranger");

        escrow = new CalpixEscrow(1 days);
        cBNB = new ConfidentialToken("Confidential BNB", "cBNB");
        cUSD = new ConfidentialToken("Confidential USD", "cUSD");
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
    }

    function _open(uint64 initBps, uint64 callBps, uint64 liqBps) internal returns (uint256 id) {
        EncryptedInput memory e = encryptValues(
            tvUint64(PRINCIPAL), tvUint64(initBps), tvUint64(callBps), tvUint64(liqBps), address(escrow), lender.addr
        );
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: auditor.addr,
            auditorUntil: uint64(block.timestamp + 30 days),
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.inputProof()
        );
        vm.prank(borrower.addr);
        escrow.accept(id);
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
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id));
        escrow.settle(id, result, proof);
    }

    function _check(uint256 id, CalpixEscrow.Check kind) internal {
        vm.prank(lender.addr);
        escrow.requestCheck(id, kind);
        _settle(id);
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

    function test_open_recordsTermsAndLetsPartiesReadPrincipal() public {
        uint256 id = _open();
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Open));
        assertEq(decrypt(escrow.principalOf(id), address(escrow), lender.key), PRINCIPAL);
        assertEq(decrypt(escrow.principalOf(id), address(escrow), borrower.key), PRINCIPAL);
    }

    function test_open_clampsThresholdsSoCallAndLiquidationNeverExceedInitial() public {
        uint256 id = _open(15_000, 16_000, 17_000);
        _post(id, 30 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);
        feed.set(510e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_open_rejectsBorrowerEqualToLender() public {
        EncryptedInput memory e = encryptValues(
            tvUint64(PRINCIPAL), tvUint64(INIT_BPS), tvUint64(CALL_BPS), tvUint64(LIQ_BPS), address(escrow), lender.addr
        );
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: lender.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.InvalidParty.selector);
        escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.inputProof()
        );
    }

    function test_draw_paysPrincipalWhenCollateralCoversInitialRatio() public {
        uint256 id = _active(30 * BNB);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        assertEq(_balance(cUSD, borrower), 1_000 * USD + PRINCIPAL);
        assertEq(_debt(id, lender), PRINCIPAL);
        assertEq(_collateral(id, borrower), 30 * BNB);
        assertEq(_balance(cBNB, borrower), 70 * BNB);
    }

    function test_draw_paysNothingWhenCollateralIsShort() public {
        uint256 id = _active(28 * BNB);
        assertEq(_balance(cUSD, borrower), 1_000 * USD);
        assertEq(_debt(id, borrower), 0);
    }

    function test_postCollateral_onlyBorrower() public {
        uint256 id = _open();
        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), stranger.addr);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotBorrower.selector);
        escrow.postCollateral(id, h, proof);
    }

    function test_withdraw_releasesExcessButNeverBelowInitialRatio() public {
        uint256 id = _active(30 * BNB);
        _withdraw(id, 1 * BNB);
        assertEq(_collateral(id, borrower), 29 * BNB);
        _withdraw(id, 1 * BNB);
        assertEq(_collateral(id, borrower), 29 * BNB);
        assertEq(_balance(cBNB, borrower), 71 * BNB);
    }

    function test_withdraw_moreThanHeldReleasesNothing() public {
        uint256 id = _open();
        _post(id, 5 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);
        _repay(id, 0);
        _withdraw(id, 6 * BNB);
        assertEq(_collateral(id, borrower), 5 * BNB);
    }

    function test_callCheck_staysActiveWhileCovered() public {
        uint256 id = _active(30 * BNB);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_callCheck_opensMarginCallWithCureDeadline() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        assertEq(escrow.cureDeadlineOf(id), block.timestamp + CURE);
    }

    function test_topUp_curesMarginCall() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        _post(id, 2 * BNB);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        assertEq(escrow.cureDeadlineOf(id), 0);
    }

    function test_marginCall_beforeDeadlineStaysOpen() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.warp(block.timestamp + CURE - 1);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_marginCall_afterDeadlineBecomesLiquidatable() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.warp(block.timestamp + CURE);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
    }

    function test_liquidationCheck_belowLiquidationLineSkipsCureWindow() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
    }

    function test_liquidationCheck_aboveLiquidationLineChangesNothing() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_liquidate_seizesDebtPlusPenaltyAndRefundsRest() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
        assertEq(_balance(cBNB, lender), 21 * BNB);
        assertEq(_balance(cBNB, borrower), 79 * BNB);
        assertEq(_collateral(id, borrower), 0);
        assertEq(_debt(id, borrower), 0);
    }

    function test_liquidate_seizesAllCollateralWhenUnderwater() public {
        uint256 id = _active(30 * BNB);
        feed.set(300e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(_balance(cBNB, lender), 30 * BNB);
        assertEq(_balance(cBNB, borrower), 70 * BNB);
    }

    function test_liquidate_abortsWhenPriceRecovered() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        feed.set(600e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        assertEq(euint64.unwrap(cBNB.confidentialBalanceOf(lender.addr)), bytes32(0));
        assertEq(_collateral(id, borrower), 30 * BNB);
        assertEq(_debt(id, lender), PRINCIPAL);
    }

    function test_liquidate_onlyLenderAndOnlyWhenLiquidatable() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.liquidate(id);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotLender.selector);
        escrow.liquidate(id);
    }

    function test_repayAndClose_returnsCollateral() public {
        uint256 id = _active(30 * BNB);
        _repay(id, PRINCIPAL);
        assertEq(_debt(id, borrower), 0);
        assertEq(_balance(cUSD, lender), 50_000 * USD);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Closed));
        assertEq(_balance(cBNB, borrower), 100 * BNB);
    }

    function test_repay_overpaymentIsCappedAtDebt() public {
        uint256 id = _active(30 * BNB);
        _repay(id, PRINCIPAL + 500 * USD);
        assertEq(_debt(id, borrower), 0);
        assertEq(_balance(cUSD, borrower), 1_000 * USD);
    }

    function test_close_refusedWhileDebtOutstanding() public {
        uint256 id = _active(30 * BNB);
        _repay(id, PRINCIPAL - 1);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        assertEq(_collateral(id, borrower), 30 * BNB);
    }

    function test_close_onlyBorrowerMayRequest() public {
        uint256 id = _active(30 * BNB);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotBorrower.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
    }

    function test_settle_rejectsReplay() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id));
        escrow.settle(id, result, proof);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, result, proof);
    }

    function test_settle_rejectsForgedResult() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id));
        vm.expectRevert();
        escrow.settle(id, !result, proof);
    }

    function test_settle_rejectsExpiredRequest() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id));
        vm.warp(block.timestamp + escrow.REQUEST_TTL() + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settle(id, result, proof);
    }

    function test_requestCheck_blockedWhileAnotherIsPending() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Liquidation);
    }

    function test_requestCheck_rejectsStalePrice() public {
        uint256 id = _active(30 * BNB);
        vm.warp(block.timestamp + 2 days);
        vm.expectRevert(CalpixEscrow.StalePrice.selector);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }

    function test_auditor_canReadBook() public {
        uint256 id = _active(30 * BNB);
        assertEq(_collateral(id, auditor), 30 * BNB);
        assertEq(_debt(id, auditor), PRINCIPAL);
    }

    function test_auditor_losesAccessToNewStateAfterMandateEnds() public {
        uint256 id = _active(30 * BNB);
        vm.warp(block.timestamp + 31 days);
        feed.set(600e8);
        assertTrue(_canRead(escrow.collateralOf(id), auditor.addr));
        _withdraw(id, 1 * BNB);
        assertFalse(_canRead(escrow.collateralOf(id), auditor.addr));
        assertTrue(_canRead(escrow.collateralOf(id), borrower.addr));
    }

    function test_stranger_cannotReadBook() public {
        uint256 id = _active(30 * BNB);
        assertFalse(_canRead(escrow.collateralOf(id), stranger.addr));
        assertFalse(_canRead(escrow.debtOf(id), stranger.addr));
        assertTrue(_canRead(escrow.debtOf(id), lender.addr));
    }

    function test_auditor_needsBorrowerConsent() public {
        uint256 id = _active(30 * BNB);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.NotLender.selector);
        escrow.proposeAuditor(id, stranger.addr, uint64(block.timestamp + 1 days));
        vm.prank(lender.addr);
        escrow.proposeAuditor(id, stranger.addr, uint64(block.timestamp + 1 days));
        assertFalse(_canRead(escrow.collateralOf(id), stranger.addr));
        vm.prank(borrower.addr);
        escrow.acceptAuditor(id);
        assertEq(_collateral(id, stranger), 30 * BNB);
    }

    function test_removeAuditor_stopsAccessToNewState() public {
        uint256 id = _active(30 * BNB);
        vm.prank(borrower.addr);
        escrow.removeAuditor(id);
        _withdraw(id, 1 * BNB);
        assertFalse(_canRead(escrow.collateralOf(id), auditor.addr));
    }

    function test_borrowerMustAcceptBeforePosting() public {
        EncryptedInput memory e = encryptValues(
            tvUint64(PRINCIPAL), tvUint64(INIT_BPS), tvUint64(CALL_BPS), tvUint64(LIQ_BPS), address(escrow), lender.addr
        );
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        uint256 id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.inputProof()
        );
        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.NotAccepted.selector);
        escrow.postCollateral(id, h, proof);
    }

    function test_cancel_returnsCollateralBeforeDraw() public {
        uint256 id = _open();
        _post(id, 10 * BNB);
        vm.prank(lender.addr);
        escrow.cancel(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Closed));
        assertEq(_balance(cBNB, borrower), 100 * BNB);
    }

    function test_draw_invalidatesStaleCloseCheck() public {
        uint256 id = _open();
        _post(id, 30 * BNB);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id));
        vm.prank(borrower.addr);
        escrow.draw(id);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, result, proof);
        assertEq(_collateral(id, lender), 30 * BNB);
    }

    function test_repay_cancelsPendingCheckSoBorrowerCanCure() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        _post(id, 2 * BNB);
        (CalpixEscrow.Check kind,) = escrow.pendingOf(id);
        assertEq(uint8(kind), uint8(CalpixEscrow.Check.None));
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_requestCheck_onlyParties() public {
        uint256 id = _active(30 * BNB);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(auditor.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }

    function test_close_allowedFromLiquidatableAfterFullRepay() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        _repay(id, PRINCIPAL);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Closed));
        assertEq(_balance(cBNB, borrower), 100 * BNB);
    }

    function test_price_rejectsNonPositiveAnswer() public {
        uint256 id = _active(30 * BNB);
        feed.set(0);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.InvalidPrice.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }
}
