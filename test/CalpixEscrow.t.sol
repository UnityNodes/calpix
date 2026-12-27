// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {ebool, euint64, euint128, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {CalpixFixture} from "./CalpixFixture.sol";
import {ConfidentialToken} from "../src/mocks/ConfidentialToken.sol";
import {MockPriceFeed} from "./mocks/MockPriceFeed.sol";
import {TokenWithDecimals} from "./mocks/TokenWithDecimals.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";
import {Vm} from "forge-std/Vm.sol";
import {console2} from "forge-std/console2.sol";

contract CalpixEscrowTest is CalpixFixture {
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
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: lender.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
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
            e.externalEuint64At(4),
            e.externalEuint64At(5),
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
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.warp(block.timestamp + escrow.termsOf(id).cureWindow + 1);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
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
        _settleClose(id);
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
        _settleClose(id);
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
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id, lender.addr));
        escrow.settle(id, lender.addr, result, proof);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, lender.addr, result, proof);
    }

    function test_settle_rejectsForgedResult() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id, lender.addr));
        vm.expectRevert();
        escrow.settle(id, lender.addr, !result, proof);
    }

    function test_settle_rejectsExpiredRequest() public {
        uint256 id = _active(30 * BNB);
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(escrow.pendingResult(id, lender.addr));
        vm.warp(block.timestamp + escrow.REQUEST_TTL() + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settle(id, lender.addr, result, proof);
    }

    function test_requestCheck_eachPartyHasItsOwnSlot() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Liquidation);
        (CalpixEscrow.Check lenders,,) = escrow.pendingOf(id, lender.addr);
        (CalpixEscrow.Check borrowers,,) = escrow.pendingOf(id, borrower.addr);
        assertEq(uint8(lenders), uint8(CalpixEscrow.Check.Call));
        assertEq(uint8(borrowers), uint8(CalpixEscrow.Check.Liquidation));
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_liquidate_cannotBeBlockedByAParkedCheck() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(borrower.addr);
        escrow.publish(id);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
    }

    function test_draw_mustCoverPrincipalPlusFee() public {
        fee = PRINCIPAL;
        uint256 id = _open();
        _post(id, 30 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);
        assertEq(_debt(id, borrower), 0);
        assertEq(_balance(cUSD, borrower), 1_000 * USD);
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
        _post(id, 1 * BNB);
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
        uint64 until = uint64(block.timestamp + 1 days);
        vm.prank(lender.addr);
        escrow.proposeAuditor(id, auditor.addr, until + 1);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.TermsChanged.selector);
        escrow.acceptAuditor(id, stranger.addr, until);
        vm.prank(lender.addr);
        escrow.proposeAuditor(id, stranger.addr, until);
        vm.prank(borrower.addr);
        escrow.acceptAuditor(id, stranger.addr, until);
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
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        uint256 id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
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
        (, ebool handle) = escrow.closingOf(id);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(handle);
        vm.prank(borrower.addr);
        escrow.draw(id);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settleClose(id, result, proof);
        assertEq(_collateral(id, lender), 30 * BNB);
    }

    function test_zeroTopUp_cannotCancelAPublishedCheck() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        _post(id, 0);
        _repay(id, 0);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_zeroTopUp_cannotCancelASealedCheck() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        _post(id, 0);
        vm.prank(lender.addr);
        escrow.publish(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_realTopUp_afterAStaleShortCheckIsCuredByAFreshOne() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _requestAndPublish(id, CalpixEscrow.Check.Call);
        _post(id, 2 * BNB);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_closeRequest_cannotBlockTheLendersCheckOrLiquidation() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _check(id, CalpixEscrow.Check.Liquidation);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settleClose(id, false, "");
    }

    function test_liquidatable_borrowerCanTopUpAndReturnToActive() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        _post(id, 10 * BNB);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(borrower.addr);
        escrow.publish(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_accept_rejectsTermsTheBorrowerDidNotSee() public {
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        uint256 id = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
        bytes32 seen = escrow.termsHashOf(id);
        vm.prank(lender.addr);
        escrow.proposeAuditor(id, stranger.addr, uint64(block.timestamp + 1 days));
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.TermsChanged.selector);
        escrow.accept(id, seen);
        bytes32 termsHash = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        escrow.accept(id, termsHash);
        (address account,,,) = _auditor(id);
        assertEq(account, stranger.addr);
    }

    function test_fee_isAddedToTheDebtAtDraw() public {
        fee = 250 * USD;
        uint256 id = _active(30 * BNB);
        assertEq(_debt(id, borrower), PRINCIPAL + 250 * USD);
        assertEq(_balance(cUSD, borrower), 1_000 * USD + PRINCIPAL);
        assertEq(decrypt(escrow.feeOf(id), address(escrow), auditor.key), 250 * USD);
    }

    function test_fee_isNotChargedWhenNothingWasPaidOut() public {
        fee = 250 * USD;
        uint256 id = _open();
        _post(id, 1 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);
        assertEq(_debt(id, borrower), 0);
    }

    function test_maturity_unpaidDebtIsShortEvenWhenFullyCovered() public {
        uint256 id = _active(60 * BNB);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
        vm.warp(block.timestamp + TERM + 1);
        feed.set(600e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        _post(id, 10 * BNB);
        vm.warp(block.timestamp + CURE + 1);
        feed.set(600e8);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidatable));
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Liquidated));
        assertEq(_balance(cBNB, lender), 17_500_000);
    }

    function test_maturity_repaidLoanIsNotShort() public {
        uint256 id = _active(30 * BNB);
        _repay(id, PRINCIPAL);
        vm.warp(block.timestamp + TERM + 1);
        _check(id, CalpixEscrow.Check.Call);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_decimals_eightDecimalCollateralIsPricedLikeSixDecimal() public {
        wide.mint(borrower.addr, 100e8);
        vm.prank(borrower.addr);
        wide.setOperator(address(escrow), type(uint48).max);
        uint256 id = _openWith(address(wide), 0);
        bytes32 termsHash = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        escrow.accept(id, termsHash);

        (externalEuint64 h, bytes memory proof) = encryptUint64(28e8, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.postCollateral(id, h, proof);
        vm.prank(borrower.addr);
        escrow.draw(id);
        assertEq(_debt(id, borrower), 0);

        (h, proof) = encryptUint64(2e8, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.postCollateral(id, h, proof);
        id = _openWith(address(wide), 0);
        termsHash = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        escrow.accept(id, termsHash);
        (h, proof) = encryptUint64(30e8, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        escrow.postCollateral(id, h, proof);
        vm.prank(borrower.addr);
        escrow.draw(id);
        assertEq(_debt(id, borrower), PRINCIPAL);

        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(decrypt(wide.confidentialBalanceOf(lender.addr), address(wide), lender.key), 2_234_042_553);
    }

    function test_decimals_rejectsAGapTheMathCannotHold() public {
        _openWith(address(huge), 1);
    }

    function test_open_rejectsMissingTermOrLoosePriceAge() public {
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: 0,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.startPrank(lender.addr);
        vm.expectRevert(CalpixEscrow.InvalidTerms.selector);
        escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
        p.term = TERM;
        p.maxPriceAge = 2 days;
        vm.expectRevert(CalpixEscrow.InvalidTerms.selector);
        escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
        vm.stopPrank();
    }

    function test_requestCheck_onlyParties() public {
        uint256 id = _active(30 * BNB);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(auditor.addr);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }

    function test_close_allowedFromLiquidatableAfterFullRepay() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        _repay(id, PRINCIPAL);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settleClose(id);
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

    function test_sealedCheck_onlyPartiesCanReadTheBit() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        assertFalse(_publicBit(id));
        assertTrue(_privateBit(id, lender));
        assertTrue(_privateBit(id, borrower));
        assertTrue(_privateBit(id, auditor));
        assertFalse(
            IACL(getCoprocessorConfig(address(escrow)).ACLAddress)
                .isAllowed(ebool.unwrap(escrow.pendingResult(id, lender.addr)), stranger.addr)
        );
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_sealedCheck_cannotBeSettledUntilPublished() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.expectRevert(CalpixEscrow.NotPublished.selector);
        escrow.settle(id, lender.addr, true, "");
    }

    function test_publish_onlyLenderOrBorrower() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.publish(id);
        vm.prank(auditor.addr);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.publish(id);
        vm.prank(lender.addr);
        escrow.publish(id);
        assertTrue(_publicBit(id));
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.AlreadyPublished.selector);
        escrow.publish(id);
    }

    function test_publish_rejectsAStaleSealedResult() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.warp(block.timestamp + escrow.SEAL_TTL() + 1);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.publish(id);
    }

    function test_sealedCheck_canBeReplacedByAFreshOne() public {
        uint256 id = _active(30 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.prank(lender.addr);
        escrow.publish(id);
        _settle(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_sealedCheck_publicTranscriptIsTheSameWhetherCoveredOrShort() public {
        uint256 covered = _active(30 * BNB);
        uint256 short = _active(30 * BNB);
        feed.set(560e8);
        bytes32[] memory a = _sealedTranscript(covered);
        feed.set(500e8);
        bytes32[] memory b = _sealedTranscript(short);
        assertEq(a.length, b.length);
        for (uint256 i = 0; i < a.length; i++) {
            assertEq(a[i], b[i]);
        }
        assertEq(uint8(escrow.statusOf(covered)), uint8(escrow.statusOf(short)));
    }

    function _sealedTranscript(uint256 id) internal returns (bytes32[] memory shape) {
        vm.recordLogs();
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        shape = new bytes32[](logs.length * 2);
        for (uint256 i = 0; i < logs.length; i++) {
            shape[2 * i] = logs[i].topics[0];
            shape[2 * i + 1] = bytes32(logs[i].data.length);
        }
        assertFalse(_publicBit(id));
    }

    function test_probe_publishedBitsBracketTheCallPrice() public {
        uint256 id = _active(30 * BNB);
        (uint256 lo, uint256 hi) = _probe(id, true);
        assertEq(lo, 500e8);
        assertEq(hi, 510e8);
    }

    function test_probe_sealedBitsLeaveTheCallPriceUnknown() public {
        uint256 id = _active(30 * BNB);
        (uint256 lo, uint256 hi) = _probe(id, false);
        assertEq(lo, 0);
        assertEq(hi, type(uint256).max);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
    }

    function test_probe_aLenderWhoActsRevealsTheCallPriceOnlyAtTheCrossing() public {
        uint256 id = _active(30 * BNB);
        uint256 lo;
        uint256 hi = type(uint256).max;
        for (uint256 price = 700e8; lo == 0; price -= 10e8) {
            vm.warp(vm.getBlockTimestamp() + escrow.CHECK_WINDOW() / escrow.CHECKS_PER_HOUR());
            feed.set(int256(price));
            vm.prank(lender.addr);
            escrow.requestCheck(id, CalpixEscrow.Check.Call);
            if (_privateBit(id, lender)) {
                vm.prank(lender.addr);
                escrow.publish(id);
                _settle(id);
                lo = price;
            } else {
                assertFalse(_publicBit(id));
                assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Active));
                hi = price;
            }
        }
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        assertEq(lo, 500e8);
        assertEq(hi, 510e8);
    }

    function _probe(uint256 id, bool publishEach) internal returns (uint256 lo, uint256 hi) {
        hi = type(uint256).max;
        for (uint256 price = 700e8; price >= 400e8; price -= 10e8) {
            if (!publishEach) vm.warp(block.timestamp + escrow.CHECK_WINDOW() / escrow.CHECKS_PER_HOUR());
            feed.set(int256(price));
            vm.prank(lender.addr);
            escrow.requestCheck(id, CalpixEscrow.Check.Call);
            if (publishEach) {
                vm.prank(lender.addr);
                escrow.publish(id);
            }
            if (!_publicBit(id)) continue;
            bool short = decryptPublic(escrow.pendingResult(id, lender.addr));
            if (short && price > lo) lo = price;
            if (!short && price < hi) hi = price;
            if (publishEach) vm.warp(block.timestamp + escrow.REQUEST_TTL() + 1);
        }
    }

    function test_covenant_drawPaysNothingWhenTotalBorrowingWouldExceedTheCap() public {
        _activeFrom(lender, type(uint64).max);
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        assertEq(_debt(capped, secondLender), 0);
        assertEq(_balance(cUSD, secondLender), 50_000 * USD);
        assertEq(_owed(), PRINCIPAL);
    }

    function test_covenant_drawPaysWhenTotalStaysWithinTheCap() public {
        _activeFrom(lender, type(uint64).max);
        uint256 capped = _activeFrom(secondLender, 20_000 * USD);
        assertEq(_debt(capped, secondLender), PRINCIPAL);
        assertEq(_owed(), 2 * uint128(PRINCIPAL));
    }

    function test_covenant_borrowingElsewhereOpensAMarginCallOnACoveredLoan() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Active));
        _activeFrom(lender, type(uint64).max);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_covenant_repayingAnotherLenderCuresTheCall() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        uint256 other = _activeFrom(lender, type(uint64).max);
        _checkAs(capped, secondLender);
        cUSD.mint(borrower.addr, 6_000 * USD);
        _repay(other, 6_000 * USD);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Active));
        assertEq(_owed(), 14_000 * uint128(USD));
    }

    function test_covenant_toppingUpCollateralDoesNotCureABreach() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        _activeFrom(lender, type(uint64).max);
        _checkAs(capped, secondLender);
        _post(capped, 10 * BNB);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.MarginCall));
    }

    function test_covenant_unresolvedBreachEndsInLiquidationAndDropsOutOfTheTotal() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        _activeFrom(lender, type(uint64).max);
        _checkAs(capped, secondLender);
        vm.warp(block.timestamp + CURE + 1);
        feed.set(600e8);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Liquidatable));
        vm.prank(secondLender.addr);
        escrow.liquidate(capped);
        _settle(capped);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Liquidated));
        assertEq(_owed(), PRINCIPAL);
    }

    function test_covenant_totalFollowsRepaymentAndFee() public {
        fee = 100 * USD;
        uint256 id = _activeFrom(lender, type(uint64).max);
        assertEq(_owed(), uint128(PRINCIPAL) + 100 * USD);
        _repay(id, 4_000 * USD);
        assertEq(_owed(), uint128(PRINCIPAL) + 100 * USD - 4_000 * USD);
    }

    function test_covenant_onlyTheBorrowerReadsTheTotal() public {
        _activeFrom(lender, type(uint64).max);
        _activeFrom(secondLender, type(uint64).max);
        bytes32 handle = euint128.unwrap(escrow.owedOf(borrower.addr, address(cUSD)));
        IACL acl = IACL(getCoprocessorConfig(address(escrow)).ACLAddress);
        assertTrue(acl.isAllowed(handle, borrower.addr));
        assertFalse(acl.isAllowed(handle, lender.addr));
        assertFalse(acl.isAllowed(handle, secondLender.addr));
        assertFalse(acl.isAllowed(handle, auditor.addr));
    }

    function test_covenant_capIsReadByThePartiesOnly() public {
        uint256 id = _activeFrom(secondLender, 15_000 * USD);
        assertEq(decrypt(escrow.totalCapOf(id), address(escrow), borrower.key), 15_000 * USD);
        assertTrue(_canRead(escrow.totalCapOf(id), secondLender.addr));
        assertFalse(_canRead(escrow.totalCapOf(id), lender.addr));
        assertFalse(_canRead(escrow.totalCapOf(id), stranger.addr));
    }

    function test_covenant_aLoanInAnotherTokenIsNotCounted() public {
        other.mint(lender.addr, 50_000 * USD);
        vm.prank(lender.addr);
        other.setOperator(address(escrow), type(uint48).max);
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);

        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(other),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(lender.addr);
        uint256 id = escrow.open(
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
        _post(id, 30 * BNB);
        vm.prank(borrower.addr);
        escrow.draw(id);

        assertEq(_balance(other, borrower), PRINCIPAL);
        assertEq(_owed(), PRINCIPAL);
        _checkAs(capped, secondLender);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Active));
    }

    function test_covenant_drawAtExactlyTheCapPaysWithTheFeeCounted() public {
        fee = 100 * USD;
        _activeFrom(lender, type(uint64).max);
        uint256 atCap = _activeFrom(secondLender, 2 * PRINCIPAL + 200 * USD);
        assertEq(_debt(atCap, secondLender), PRINCIPAL + 100 * USD);
    }

    function test_covenant_drawOneUnitOverTheCapPaysNothing() public {
        fee = 100 * USD;
        _activeFrom(lender, type(uint64).max);
        uint256 over = _activeFrom(secondLender, 2 * PRINCIPAL + 200 * USD - 1);
        assertEq(_debt(over, secondLender), 0);
    }

    function test_covenant_auditorReadsTheCap() public {
        uint256 id = _activeFrom(secondLender, 15_000 * USD);
        assertEq(decrypt(escrow.totalCapOf(id), address(escrow), auditor.key), 15_000 * USD);
    }

    function test_covenant_aStartedSeizureIsFinalEvenIfAnotherLoanIsRepaid() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        uint256 other = _activeFrom(lender, type(uint64).max);
        _checkAs(capped, secondLender);
        vm.warp(block.timestamp + CURE + 1);
        feed.set(600e8);
        _checkAs(capped, secondLender);
        vm.prank(secondLender.addr);
        escrow.liquidate(capped);
        cUSD.mint(borrower.addr, 6_000 * USD);
        _repay(other, 6_000 * USD);
        _settle(capped);
        assertEq(uint8(escrow.statusOf(capped)), uint8(CalpixEscrow.Status.Liquidated));
        assertEq(_owed(), 4_000 * uint128(USD));
    }

    function test_covenant_anotherBorrowersLoansAreNotCounted() public {
        _activeFrom(lender, type(uint64).max);
        bytes32 handle = euint128.unwrap(escrow.owedOf(stranger.addr, address(cUSD)));
        assertEq(handle, bytes32(0));
    }

    function test_covenant_totalReturnsToZeroAfterRepayAndClose() public {
        uint256 id = _activeFrom(lender, type(uint64).max);
        _repay(id, PRINCIPAL);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settleClose(id);
        assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.Closed));
        assertEq(_owed(), 0);
    }

    function test_hcu_perValueCosts() public {
        uint256 id = _active(30 * BNB);
        console2.log("HCU debt after draw", getHCU(escrow.debtOf(id)));
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        uint256 checkHcu = getHCU(escrow.pendingResult(id, lender.addr));
        console2.log("HCU call check bit", checkHcu);
        _withdraw(id, 1 * BNB);
        console2.log("HCU collateral after withdraw", getHCU(escrow.collateralOf(id)));
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        (, ebool stillShort) = escrow.seizingOf(id);
        uint256 seizeHcu = getHCU(stillShort);
        console2.log("HCU liquidation bit", seizeHcu);
        assertGt(checkHcu, 0);
        assertGt(seizeHcu, 0);
    }

    function test_probe_aLenderCannotTestTheTotalWithoutTheBorrowerAcceptingAndDrawing() public {
        _activeFrom(lender, type(uint64).max);
        EncryptedInput memory e;
        opener = secondLender;
        totalCap = 1;
        e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        opener = lender;
        totalCap = type(uint64).max;
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: borrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(cBNB),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: CURE,
            term: TERM,
            maxPriceAge: 1 days,
            penaltyBps: PENALTY_BPS
        });
        vm.prank(secondLender.addr);
        uint256 probe = escrow.open(
            p,
            e.externalEuint64At(0),
            e.externalEuint64At(1),
            e.externalEuint64At(2),
            e.externalEuint64At(3),
            e.externalEuint64At(4),
            e.externalEuint64At(5),
            e.inputProof()
        );
        vm.prank(secondLender.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.requestCheck(probe, CalpixEscrow.Check.Call);

        bytes32 termsHash = escrow.termsHashOf(probe);
        vm.prank(borrower.addr);
        escrow.accept(probe, termsHash);
        vm.prank(secondLender.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.requestCheck(probe, CalpixEscrow.Check.Call);
    }

    function test_budget_aSeventhCheckInAnHourIsRefused() public {
        uint256 id = _active(30 * BNB);
        _spendBudget(id, lender, escrow.CHECKS_PER_HOUR());
        (uint256 left,) = escrow.checksLeft(id, lender.addr);
        assertEq(left, 0);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.CheckLimit.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }

    function test_budget_theBorrowerKeepsItsOwnChecksToCure() public {
        uint256 id = _active(30 * BNB);
        _spendBudget(id, lender, escrow.CHECKS_PER_HOUR());
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        (uint256 left,) = escrow.checksLeft(id, borrower.addr);
        assertEq(left, escrow.CHECKS_PER_HOUR() - 1);
    }

    function test_budget_refillsAfterTheWindow() public {
        uint256 id = _active(30 * BNB);
        _spendBudget(id, lender, escrow.CHECKS_PER_HOUR());
        vm.warp(block.timestamp + escrow.CHECK_WINDOW());
        feed.set(600e8);
        (uint256 left, uint64 resetsAt) = escrow.checksLeft(id, lender.addr);
        assertEq(left, escrow.CHECKS_PER_HOUR());
        assertEq(resetsAt, 0);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
    }

    function test_budget_isPerAgreement() public {
        uint256 first = _active(30 * BNB);
        uint256 second = _active(30 * BNB);
        _spendBudget(first, lender, escrow.CHECKS_PER_HOUR());
        vm.prank(lender.addr);
        escrow.requestCheck(second, CalpixEscrow.Check.Call);
    }
}
