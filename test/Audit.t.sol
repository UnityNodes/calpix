// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {ConfidentialToken} from "../src/mocks/ConfidentialToken.sol";
import {MockPriceFeed} from "./mocks/MockPriceFeed.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";

interface IACLPublish {
    function allowForDecryption(bytes32[] memory handlesList) external;
}

contract AuditTest is TestFhevm {
    uint64 constant BNB = 1e6;
    uint64 constant USD = 1e6;
    uint64 constant PRINCIPAL = 10_000 * USD;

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
        cBNB = new ConfidentialToken("Confidential BNB", "cBNB");
        cUSD = new ConfidentialToken("Confidential USD", "cUSD");
        address[] memory tokens = new address[](2);
        (tokens[0], tokens[1]) = (address(cBNB), address(cUSD));
        escrow = new CalpixEscrow(tokens);
        feed = new MockPriceFeed(8, 600e8);
        cBNB.mint(borrower.addr, 100 * BNB);
        cUSD.mint(lender.addr, 50_000 * USD);
        vm.prank(borrower.addr);
        cBNB.setOperator(address(escrow), type(uint48).max);
        vm.prank(lender.addr);
        cUSD.setOperator(address(escrow), type(uint48).max);
    }

    function _active(uint64 collateral) internal returns (uint256 id) {
        TypedValue[] memory v = new TypedValue[](6);
        v[0] = tvUint64(PRINCIPAL);
        v[1] = tvUint64(0);
        v[2] = tvUint64(17_400);
        v[3] = tvUint64(15_300);
        v[4] = tvUint64(14_300);
        v[5] = tvUint64(type(uint64).max);
        EncryptedInput memory e = encryptValues(v, address(escrow), lender.addr);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: auditor.addr,
            auditorUntil: uint64(block.timestamp + 30 days),
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: 12 hours,
            term: 30 days,
            maxPriceAge: 1 days,
            penaltyBps: 500
        });
        vm.prank(lender.addr);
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
        bytes32 h = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        escrow.accept(id, h);
        (externalEuint64 x, bytes memory proof) = encryptUint64(collateral, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.postCollateral(id, x, proof);
        vm.prank(borrower.addr);
        escrow.draw(id);
    }

    function _settle(uint256 id) internal {
        (uint64 seizing, ebool handle) = escrow.seizingOf(id);
        if (seizing != 0) {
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

    function _lenderCheck(uint256 id, CalpixEscrow.Check kind) internal {
        vm.prank(lender.addr);
        escrow.requestCheck(id, kind);
        vm.prank(lender.addr);
        escrow.publish(id);
        _settle(id);
    }

    function _acl() internal view returns (address) {
        return getCoprocessorConfig(address(escrow)).ACLAddress;
    }

    function test_acl_aReaderCanPassOnOrPublishTheHandlesItHolds() public {
        uint256 id = _active(30 * BNB);
        assertFalse(IACL(_acl()).isAllowedForDecryption(euint64.unwrap(escrow.collateralOf(id))));

        bytes32[] memory hs = new bytes32[](2);
        hs[0] = euint64.unwrap(escrow.collateralOf(id));
        hs[1] = euint64.unwrap(escrow.debtOf(id));
        vm.prank(auditor.addr);
        IACLPublish(_acl()).allowForDecryption(hs);

        assertEq(decryptPublic(escrow.collateralOf(id)), 30 * BNB);
        assertEq(decryptPublic(escrow.debtOf(id)), PRINCIPAL);

        bytes32 principalHandle = euint64.unwrap(escrow.principalOf(id));
        address acl = _acl();
        vm.prank(auditor.addr);
        IACL(acl).allow(principalHandle, stranger.addr);
        assertEq(decrypt(escrow.principalOf(id), address(escrow), stranger.key), PRINCIPAL);
    }

    function test_acl_aSealedBitMadePublicOutsideTheEscrowCannotBeSettled() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);

        bytes32[] memory hs = new bytes32[](1);
        hs[0] = ebool.unwrap(escrow.pendingResult(id, lender.addr));
        vm.prank(auditor.addr);
        IACLPublish(_acl()).allowForDecryption(hs);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id, lender.addr));
        assertTrue(result);

        vm.expectRevert();
        escrow.settle(id, lender.addr, result, proof);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_liquidate_aTouchOfTheLiquidationLineDoesNotSeizeOnceThePriceIsBackAboveIt() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _lenderCheck(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));

        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);

        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        assertEq(decrypt(escrow.collateralOf(id), address(escrow), borrower.key), 30 * BNB);

        vm.warp(block.timestamp + 6 minutes);
        _lenderCheck(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        assertEq(escrow.cureDeadlineOf(id), block.timestamp + 12 hours);
    }

    function test_liquidate_aTouchDuringAMarginCallKeepsTheCureWindow() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _lenderCheck(id, CalpixEscrow.Check.Call);
        uint64 deadline = escrow.cureDeadlineOf(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));

        vm.warp(block.timestamp + 10 minutes);
        feed.set(470e8);
        _lenderCheck(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));

        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);

        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        assertEq(escrow.cureDeadlineOf(id), deadline);
        assertEq(decrypt(escrow.collateralOf(id), address(escrow), borrower.key), 30 * BNB);
    }

    function test_liquidate_belowTheLiquidationLineStillSeizesAtOnce() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _lenderCheck(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
    }

    function test_liquidate_afterTheCureWindowTheCallLineDecides() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _lenderCheck(id, CalpixEscrow.Check.Call);
        vm.warp(block.timestamp + 12 hours + 1);
        feed.set(500e8);
        _lenderCheck(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
    }
}
