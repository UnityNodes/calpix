// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {CalpixFixture} from "./CalpixFixture.sol";
import {MockPriceFeed} from "./mocks/MockPriceFeed.sol";

contract BoundsTest is CalpixFixture {
    function _params() internal view returns (CalpixEscrow.OpenParams memory) {
        return CalpixEscrow.OpenParams({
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
    }

    function _openRaw(CalpixEscrow.OpenParams memory p, bytes4 expected) internal returns (uint256 id) {
        EncryptedInput memory e = _enc(INIT_BPS, CALL_BPS, LIQ_BPS);
        if (expected != bytes4(0)) vm.expectRevert(expected);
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
    }

    function _empty(Account memory who) internal {
        uint64 all = _balance(cUSD, who);
        (externalEuint64 h, bytes memory proof) = encryptUint64(all, address(cUSD), who.addr);
        vm.prank(who.addr);
        cUSD.confidentialTransfer(stranger.addr, h, proof);
    }

    function _bps(uint256 id) internal returns (uint64, uint64, uint64) {
        (euint64 i, euint64 c, euint64 l) = escrow.thresholdsOf(id);
        return (
            decrypt(i, address(escrow), lender.key),
            decrypt(c, address(escrow), lender.key),
            decrypt(l, address(escrow), lender.key)
        );
    }

    function test_constants_areTheDocumentedOnes() public view {
        assertEq(escrow.CHECKS_PER_HOUR(), 6);
        assertEq(escrow.CHECK_WINDOW(), 1 hours);
        assertEq(escrow.REQUEST_TTL(), 1 hours);
        assertEq(escrow.SEAL_TTL(), 15 minutes);
        assertEq(escrow.MAX_RATIO_BPS(), 1_000_000);
        assertEq(escrow.MAX_PENALTY_BPS(), 2_000);
        assertEq(escrow.MAX_PRINCIPAL(), 1 << 62);
    }

    function test_open_rejectsBadParties() public {
        CalpixEscrow.OpenParams memory p = _params();
        p.borrower = address(0);
        _openRaw(p, CalpixEscrow.InvalidParty.selector);
        p = _params();
        p.auditor = lender.addr;
        _openRaw(p, CalpixEscrow.InvalidParty.selector);
        p = _params();
        p.auditor = borrower.addr;
        _openRaw(p, CalpixEscrow.InvalidParty.selector);
    }

    function test_open_rejectsBadTerms() public {
        CalpixEscrow.OpenParams memory p = _params();
        p.priceFeed = address(0);
        _openRaw(p, CalpixEscrow.InvalidTerms.selector);
        p = _params();
        p.penaltyBps = 2_001;
        _openRaw(p, CalpixEscrow.InvalidTerms.selector);
        p = _params();
        p.cureWindow = 0;
        _openRaw(p, CalpixEscrow.InvalidTerms.selector);
        p = _params();
        p.auditorUntil = uint64(block.timestamp);
        _openRaw(p, CalpixEscrow.InvalidTerms.selector);
    }

    function test_open_clampsRatiosAndKeepsLiquidationUnderCall() public {
        (uint64 i, uint64 c, uint64 l) = _bps(_open(type(uint64).max, 15_300, 16_000));
        assertEq(i, 1_000_000);
        assertEq(c, 15_300);
        assertEq(l, 15_300);
    }

    function test_open_capsPrincipalAndFee() public {
        fee = 5 * PRINCIPAL;
        assertEq(decrypt(escrow.feeOf(_open()), address(escrow), lender.key), PRINCIPAL);
        principal = type(uint64).max;
        assertEq(decrypt(escrow.principalOf(_open()), address(escrow), lender.key), uint64(1) << 62);
    }

    function test_draw_booksOnlyWhatTheLenderCouldPay() public {
        fee = 100 * USD;
        _empty(lender);
        uint256 id = _active(30 * BNB);
        assertEq(_balance(cUSD, borrower), 1_000 * USD);
        assertEq(_debt(id, borrower), 0);
        assertEq(_owed(), 0);
    }

    function test_postCollateral_creditsOnlyWhatArrived() public {
        uint256 id = _open();
        _post(id, 101 * BNB);
        assertEq(_collateral(id, borrower), 0);
        assertEq(_balance(cBNB, borrower), 100 * BNB);
    }

    function test_repay_reducesTheDebtOnlyByWhatWasPaid() public {
        uint256 id = _active(30 * BNB);
        _empty(borrower);
        _repay(id, PRINCIPAL);
        assertEq(_debt(id, borrower), PRINCIPAL);
        assertEq(_owed(), PRINCIPAL);
    }

    function test_status_drawAndCancelOnlyWhileOpenWithdrawOnlyBeforeACall() public {
        uint256 id = _active(30 * BNB);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.draw(id);
        vm.prank(lender.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.cancel(id);

        (externalEuint64 h, bytes memory proof) = encryptUint64(BNB, address(escrow), borrower.addr);
        feed.set(500e8);
        _check(id, CalpixEscrow.Check.Call);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.withdrawCollateral(id, h, proof);
        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.WrongStatus.selector);
        escrow.withdrawCollateral(id, h, proof);
    }

    function test_access_aStrangerCannotCancelOrTouchTheAuditor() public {
        uint256 id = _open();
        vm.startPrank(stranger.addr);
        vm.expectRevert(CalpixEscrow.NotLender.selector);
        escrow.cancel(id);
        vm.expectRevert(CalpixEscrow.NotParty.selector);
        escrow.removeAuditor(id);
        vm.expectRevert(CalpixEscrow.NotLender.selector);
        escrow.proposeAuditor(id, stranger.addr, uint64(block.timestamp + 1 days));
        vm.stopPrank();
    }

    function test_auditor_proposalIsChecked() public {
        uint256 id = _open();
        uint64 soon = uint64(block.timestamp + 1 days);
        vm.startPrank(lender.addr);
        vm.expectRevert(CalpixEscrow.InvalidParty.selector);
        escrow.proposeAuditor(id, address(0), soon);
        vm.expectRevert(CalpixEscrow.InvalidParty.selector);
        escrow.proposeAuditor(id, borrower.addr, soon);
        vm.expectRevert(CalpixEscrow.InvalidTerms.selector);
        escrow.proposeAuditor(id, stranger.addr, uint64(block.timestamp));
        escrow.proposeAuditor(id, stranger.addr, soon);
        vm.stopPrank();
        vm.warp(soon);
        vm.prank(borrower.addr);
        vm.expectRevert(CalpixEscrow.InvalidTerms.selector);
        escrow.acceptAuditor(id, stranger.addr, soon);
    }

    function test_auditor_readsTheRatioLines() public {
        (euint64 i, euint64 c, euint64 l) = escrow.thresholdsOf(_open());
        assertTrue(_canRead(i, auditor.addr) && _canRead(c, auditor.addr) && _canRead(l, auditor.addr));
        assertFalse(_canRead(i, stranger.addr) || _canRead(c, stranger.addr) || _canRead(l, stranger.addr));
    }

    function test_close_rejectsAForgedOrExpiredAnswer() public {
        uint256 id = _active(30 * BNB);
        vm.prank(borrower.addr);
        escrow.requestCheck(id, CalpixEscrow.Check.Close);
        (, ebool handle) = escrow.closingOf(id);
        (bool result, bytes memory proof) = decryptPublicWithSignatures(handle);
        assertFalse(result);
        vm.expectRevert();
        escrow.settleClose(id, true, proof);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.expectRevert(CalpixEscrow.RequestExpired.selector);
        escrow.settleClose(id, result, proof);
    }

    function test_price_rejectsNegativeAndOversizedAnswers() public {
        uint256 id = _active(30 * BNB);
        int256[2] memory bad = [int256(-1), int256(uint256(type(uint64).max))];
        for (uint256 i; i < bad.length; ++i) {
            feed.set(bad[i]);
            vm.prank(lender.addr);
            vm.expectRevert(CalpixEscrow.InvalidPrice.selector);
            escrow.requestCheck(id, CalpixEscrow.Check.Call);
        }
    }

    function test_price_readsFeedsWithOtherDecimals() public {
        uint8[2] memory decimals = [uint8(6), 18];
        for (uint256 i; i < decimals.length; ++i) {
            feed = new MockPriceFeed(decimals[i], int256(600 * 10 ** decimals[i]));
            uint256 id = _active(30 * BNB);
            assertEq(_debt(id, borrower), PRINCIPAL);
            feed.set(int256(500 * 10 ** decimals[i]));
            _check(id, CalpixEscrow.Check.Call);
            assertEq(uint8(escrow.statusOf(id)), uint8(CalpixEscrow.Status.MarginCall));
        }
    }

    function testFuzz_tokensAndTotalsAreConserved(uint64 post, uint64 out_, uint64 pay, uint256 price) public {
        post = uint64(bound(post, 0, 120 * BNB));
        out_ = uint64(bound(out_, 0, 120 * BNB));
        pay = uint64(bound(pay, 0, 2 * PRINCIPAL));
        price = bound(price, 100e8, 900e8);
        uint256 a = _active(post);
        uint256 b = _activeFrom(secondLender, 15_000 * USD);
        _withdraw(a, out_);
        _repay(a, pay);
        feed.set(int256(price));
        _check(a, CalpixEscrow.Check.Liquidation);
        if (escrow.statusOf(a) == CalpixEscrow.Status.Liquidatable) {
            vm.prank(lender.addr);
            escrow.liquidate(a);
            _settle(a);
        }
        uint256 held = plaintextOf(cBNB.confidentialBalanceOf(address(escrow)));
        assertEq(held, uint256(_collateral(a, borrower)) + _collateral(b, borrower));
        uint256 lenderHas = euint64.unwrap(cBNB.confidentialBalanceOf(lender.addr)) == 0 ? 0 : _balance(cBNB, lender);
        assertEq(held + _balance(cBNB, borrower) + lenderHas, 100 * BNB);
        assertEq(_owed(), uint256(_debt(a, borrower)) + _debt(b, borrower));
    }

    function test_decimals_eightDecimalDebtIsPricedLikeSixDecimal() public {
        loanToken = address(wide);
        principal = 10_000e8;
        wide.mint(lender.addr, 20_000e8);
        vm.prank(lender.addr);
        wide.setOperator(address(escrow), type(uint48).max);

        uint256 thin = _openWith(address(cBNB), 0);
        uint256 id = _openWith(address(cBNB), 0);
        uint256[2] memory loans = [thin, id];
        uint64[2] memory pledged = [28 * BNB, 30 * BNB];
        uint64[2] memory drawn = [uint64(0), 10_000e8];
        for (uint256 i; i < loans.length; ++i) {
            bytes32 termsHash = escrow.termsHashOf(loans[i]);
            vm.prank(borrower.addr);
            escrow.accept(loans[i], termsHash);
            _post(loans[i], pledged[i]);
            vm.prank(borrower.addr);
            escrow.draw(loans[i]);
            assertEq(_debt(loans[i], borrower), drawn[i]);
        }

        feed.set(470e8);
        _check(id, CalpixEscrow.Check.Liquidation);
        vm.prank(lender.addr);
        escrow.liquidate(id);
        _settle(id);
        assertEq(_balance(cBNB, lender), 22_340_425);
    }
}
