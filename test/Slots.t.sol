// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {CalpixFixture} from "./CalpixFixture.sol";

contract SlotsTest is CalpixFixture {
    function _publishAs(uint256 id, Account memory who, CalpixEscrow.Check kind) internal {
        vm.prank(who.addr);
        escrow.requestCheck(id, kind);
        vm.prank(who.addr);
        escrow.publish(id);
    }

    function _proofOf(uint256 id, Account memory who) internal returns (bool, bytes memory) {
        return decryptPublicWithSignatures(escrow.pendingResult(id, who.addr));
    }

    function _expectStatus(uint256 id, CalpixEscrow.Status status) internal view {
        assertEq(uint8(escrow.statusOf(id)), uint8(status));
    }

    function test_slots_aBorrowerCannotKeepTheLenderFromCallingAMaturedLoan() public {
        uint256 id = _active(30 * BNB);
        vm.warp(block.timestamp + TERM + 1);
        feed.set(600e8);
        _publishAs(id, borrower, CalpixEscrow.Check.Liquidation);
        _publishAs(id, lender, CalpixEscrow.Check.Call);
        _publishAs(id, borrower, CalpixEscrow.Check.Liquidation);
        _settleOf(id, borrower.addr);
        _settleOf(id, lender.addr);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
    }

    function test_slots_aLenderCannotKeepTheBorrowerFromCuring() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        _post(id, 5 * BNB);
        _publishAs(id, lender, CalpixEscrow.Check.Liquidation);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        _publishAs(id, lender, CalpixEscrow.Check.Liquidation);
        _settleOf(id, lender.addr);
        _settleOf(id, borrower.addr);
        _expectStatus(id, CalpixEscrow.Status.Active);
    }

    function test_slots_anOlderCoveredAnswerCannotUndoANewerMarginCall() public {
        uint256 id = _active(30 * BNB);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = _proofOf(id, borrower);
        assertFalse(result);
        vm.expectRevert(CalpixEscrow.Superseded.selector);
        escrow.settle(id, borrower.addr, result, proof);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
    }

    function test_slots_anOlderShortAnswerCannotUndoANewerCure() public {
        CalpixEscrow.Check[2] memory kinds = [CalpixEscrow.Check.Call, CalpixEscrow.Check.Liquidation];
        for (uint256 i; i < kinds.length; ++i) {
            feed.set(600e8);
            uint256 id = _active(30 * BNB);
            feed.set(470e8);
            _publishAs(id, lender, kinds[i]);
            feed.set(600e8);
            _publishAs(id, borrower, CalpixEscrow.Check.Call);
            _settleOf(id, borrower.addr);
            (bool result, bytes memory proof) = _proofOf(id, lender);
            assertTrue(result);
            vm.expectRevert(CalpixEscrow.Superseded.selector);
            escrow.settle(id, lender.addr, result, proof);
            _expectStatus(id, CalpixEscrow.Status.Active);
        }
    }

    function test_slots_aBorrowersShortAnswerDoesNotVoidTheLendersLiquidationCheck() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _publishAs(id, lender, CalpixEscrow.Check.Liquidation);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        _settleOf(id, borrower.addr);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
        _settleOf(id, lender.addr);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
    }

    function test_slots_aPartyPublishesOnlyItsOwnCheck() public {
        uint256 id = _active(30 * BNB);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        vm.prank(lender.addr);
        escrow.publish(id);
    }

    function test_slots_anAnswerExpiresAnHourAfterTheRequestNotThePublish() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        uint256 asked = vm.getBlockTimestamp();
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.warp(asked + 14 minutes);
        vm.prank(lender.addr);
        escrow.publish(id);
        (bool result, bytes memory proof) = _proofOf(id, lender);
        vm.warp(asked + 1 hours + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settle(id, lender.addr, result, proof);
        vm.warp(asked + 1 hours);
        escrow.settle(id, lender.addr, result, proof);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
    }

    function test_seizure_freezesTheBookAndTheChecksWhileItIsLive() public {
        uint256 id = _active(30 * BNB);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        (bool result, bytes memory answer) = _proofOf(id, borrower);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);

        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), borrower.addr);
        vm.startPrank(borrower.addr);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.postCollateral(id, h, proof);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.repay(id, h, proof);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        vm.stopPrank();
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.liquidate(id);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.settle(id, borrower.addr, result, answer);

        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Liquidated);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, borrower.addr, result, answer);
    }

    function test_seizure_expiresAndLetsTheBorrowerBackIn() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        (, ebool handle) = escrow.seizingOf(id);
        (bool short, bytes memory proof) = decryptPublicWithSignatures(handle);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settleSeize(id, short, proof);
        _post(id, 10 * BNB);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settleSeize(id, short, proof);
        assertEq(_collateral(id, borrower), 40 * BNB);
    }

    function _liquidatable() internal returns (uint256 id) {
        id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
    }

    function test_seizure_anUnansweredOneGivesTheBorrowerAnHourBeforeTheNext() public {
        uint256 id = _liquidatable();
        uint256 started = vm.getBlockTimestamp();
        vm.prank(lender.addr);
        escrow.liquidate(id);
        vm.warp(started + 1 hours + 1);
        feed.set(470e8);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.SeizureCooldown.selector);
        escrow.liquidate(id);
        _post(id, 1 * BNB);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.SeizureCooldown.selector);
        escrow.liquidate(id);
        vm.warp(started + 2 hours);
        feed.set(450e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Liquidated);
    }

    function test_seizure_theWaitHoldsToTheLastSecondWhateverTheAnswers() public {
        uint256 id = _active(30 * BNB);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        (bool covered, bytes memory proof) = _proofOf(id, borrower);
        assertFalse(covered);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        uint256 started = vm.getBlockTimestamp();
        vm.prank(lender.addr);
        escrow.liquidate(id);
        vm.warp(started + 1 hours);
        vm.expectRevert(CalpixEscrow.CheckPending.selector);
        escrow.settle(id, borrower.addr, covered, proof);
        vm.warp(started + 1 hours + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settle(id, borrower.addr, covered, proof);

        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Call);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
        _repay(id, 100 * USD);
        assertEq(_debt(id, borrower), PRINCIPAL - 100 * USD);
        vm.warp(started + 2 hours - 1);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.SeizureCooldown.selector);
        escrow.liquidate(id);
    }

    function _abortedAfterTheDeadline() internal returns (uint256 id) {
        feed.set(600e8);
        id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        uint64 deadline = escrow.cureDeadlineOf(id);
        vm.warp(deadline - 1);
        feed.set(470e8);
        _publishAs(id, borrower, CalpixEscrow.Check.Liquidation);
        _check(id, CalpixEscrow.Check.Liquidation);
        feed.set(500e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        vm.warp(deadline + 60);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
    }

    function test_marginCall_pastItsDeadlineStillObeysTheCallLine() public {
        uint256 id = _abortedAfterTheDeadline();
        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), borrower.addr);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.withdrawCollateral(id, h, proof);
        _check(id, CalpixEscrow.Check.Call);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Liquidated);
    }

    function test_marginCall_pastItsDeadlineCanStillBeCured() public {
        uint256 id = _abortedAfterTheDeadline();
        _post(id, 5 * BNB);
        _checkAs(id, borrower);
        _expectStatus(id, CalpixEscrow.Status.Active);
        assertEq(escrow.cureDeadlineOf(id), 0);
    }

    function test_marginCall_anOldLiquidationAnswerReopensButTheSeizureChecksAgain() public {
        uint256 id = _abortedAfterTheDeadline();
        _settleOf(id, borrower.addr);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
        feed.set(600e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Active);
    }

    function test_seizure_aCuredLoanCanBeSeizedAgainWithoutTheWait() public {
        uint256 id = _liquidatable();
        vm.prank(lender.addr);
        escrow.liquidate(id);
        vm.warp(vm.getBlockTimestamp() + 1 hours + 1);
        feed.set(600e8);
        _check(id, CalpixEscrow.Check.Call);
        _expectStatus(id, CalpixEscrow.Status.Active);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Liquidated);
    }

    function test_seizure_aCoveredAnswerLiftsTheWait() public {
        uint256 id = _liquidatable();
        feed.set(600e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Active);
        assertEq(escrow.liquidateFromOf(id), 0);
    }

    function test_seizure_abortedAtTheLiquidationLineKeepsTheMarginCall() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        uint64 deadline = escrow.cureDeadlineOf(id);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.warp(deadline - 1);
        feed.set(500e8);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        vm.warp(deadline + 60);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
        assertEq(escrow.cureDeadlineOf(id), deadline);
        _settleOf(id, borrower.addr);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
    }

    function test_seizure_abortedAtTheCallLineVoidsOlderShortAnswers() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.warp(escrow.cureDeadlineOf(id) + 1);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        _expectStatus(id, CalpixEscrow.Status.Liquidatable);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        feed.set(600e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        _expectStatus(id, CalpixEscrow.Status.Active);
        (bool result, bytes memory proof) = _proofOf(id, borrower);
        assertTrue(result);
        vm.expectRevert(CalpixEscrow.Superseded.selector);
        escrow.settle(id, borrower.addr, result, proof);
    }

    function test_slots_aHeldCoveredAnswerBuysAtMostOneNewCureWindow() public {
        uint256 id = _active(30 * BNB);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        uint64 deadline = escrow.cureDeadlineOf(id);
        vm.warp(deadline - 10);
        feed.set(520e8);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        vm.warp(deadline + 30 minutes);
        feed.set(500e8);
        _publishAs(id, lender, CalpixEscrow.Check.Call);
        _settleOf(id, borrower.addr);
        _settleOf(id, lender.addr);
        _expectStatus(id, CalpixEscrow.Status.MarginCall);
        assertEq(escrow.cureDeadlineOf(id), block.timestamp + CURE);
    }

    function test_close_needsAnAcceptedAgreement() public {
        uint256 id = _openWith(address(cBNB), 0);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.NotAccepted.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
    }

    function test_accept_worksOnce() public {
        uint256 id = _open();
        bytes32 termsHash = escrow.termsHashOf(id);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.accept(id, termsHash);
    }

    function test_termsHash_coversEveryTermTheBorrowerAccepts() public {
        uint256 id = _openWith(address(cBNB), 0);
        (euint64 init, euint64 call_, euint64 liq) = escrow.thresholdsOf(id);
        (,, address proposed, uint64 until) = _auditor(id);
        assertEq(
            escrow.termsHashOf(id),
            keccak256(
                abi.encode(
                    escrow.termsOf(id), escrow.principalOf(id), escrow.feeOf(id), init, call_, liq, escrow.totalCapOf(id), proposed, until
                )
            )
        );
    }

    function test_liquidationCheck_isRefusedOnceLiquidatable() public {
        uint256 id = _liquidatable();
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.requestCheck(id, CalpixEscrow.Check.Liquidation);
    }

    function test_seizure_rejectsAForgedAnswer() public {
        uint256 id = _active(30 * BNB);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        feed.set(600e8);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        (, ebool handle) = escrow.seizingOf(id);
        (bool short, bytes memory proof) = decryptPublicWithSignatures(handle);
        assertFalse(short);
        vm.expectRevert();
        escrow.settleSeize(id, true, proof);
    }

    function test_close_dropsEveryWaitingCheck() public {
        uint256 id = _active(30 * BNB);
        _repay(id, PRINCIPAL);
        _publishAs(id, lender, CalpixEscrow.Check.Call);
        _publishAs(id, borrower, CalpixEscrow.Check.Call);
        (bool result, bytes memory proof) = _proofOf(id, lender);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        _settleClose(id);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, lender.addr, result, proof);
        vm.expectRevert(CalpixEscrow.NoPendingCheck.selector);
        escrow.settle(id, borrower.addr, result, proof);
        _expectStatus(id, CalpixEscrow.Status.Closed);
    }

    function test_maturity_theDueSecondItselfIsStillOnTime() public {
        uint256 id = _active(60 * BNB);
        vm.warp(escrow.dueAtOf(id));
        feed.set(600e8);
        _withdraw(id, 10 * BNB);
        assertEq(_collateral(id, borrower), 50 * BNB);
        vm.prank(lender.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Call);
        assertFalse(_privateBit(id, lender));
    }

    function test_withdraw_isRefusedOnceTheLoanIsPastDue() public {
        uint256 id = _active(60 * BNB);
        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), borrower.addr);
        vm.warp(block.timestamp + TERM + 1);
        feed.set(600e8);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.PastDue.selector);
        escrow.withdrawCollateral(id, h, proof);
    }

    function test_withdraw_releasesNothingWhileTheBorrowerIsOverTheCap() public {
        uint256 capped = _activeFrom(secondLender, 15_000 * USD);
        _post(capped, 20 * BNB);
        uint256 other_ = _activeFrom(lender, type(uint64).max);
        _withdraw(capped, 10 * BNB);
        assertEq(_collateral(capped, borrower), 50 * BNB);
        _repay(other_, 5_000 * USD);
        _withdraw(capped, 10 * BNB);
        assertEq(_collateral(capped, borrower), 40 * BNB);
    }
}
