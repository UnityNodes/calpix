// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {CalpixFixture} from "./CalpixFixture.sol";
import {HandleReturningToken} from "./mocks/HandleReturningToken.sol";

contract IsolationTest is CalpixFixture {
    Account thiefLender;
    Account thiefBorrower;
    HandleReturningToken evil;
    CalpixEscrow target;

    function setUp() public override {
        super.setUp();
        thiefLender = makeAccount("thiefLender");
        thiefBorrower = makeAccount("thiefBorrower");
        evil = new HandleReturningToken();
        address[] memory tokens = new address[](3);
        (tokens[0], tokens[1], tokens[2]) = (address(cBNB), address(cUSD), address(evil));
        target = new CalpixEscrow(tokens);
        escrow = target;
        vm.prank(borrower.addr);
        cBNB.setOperator(address(target), type(uint48).max);
        vm.prank(lender.addr);
        cUSD.setOperator(address(target), type(uint48).max);
    }

    function _openThief() internal returns (uint256 id) {
        externalEuint64 zero = externalEuint64.wrap(bytes32(0));
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: thiefBorrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(evil),
            debtToken: address(evil),
            priceFeed: address(feed),
            cureWindow: 1,
            term: 1,
            maxPriceAge: 1 days,
            penaltyBps: 0
        });
        vm.prank(thiefLender.addr);
        id = target.open(p, zero, zero, zero, zero, zero, zero, "");
        bytes32 termsHash = target.termsHashOf(id);
        vm.prank(thiefBorrower.addr);
        target.accept(id, termsHash);
    }

    function _expectForeign(uint256 id, uint8 step) internal {
        externalEuint64 zero = externalEuint64.wrap(bytes32(0));
        vm.expectRevert(CalpixEscrow.ForeignAmount.selector);
        vm.prank(thiefBorrower.addr);
        if (step == 0) target.postCollateral(id, zero, "");
        else if (step == 1) target.draw(id);
        else target.repay(id, zero, "");
    }

    function test_isolation_aTokenCannotFeedAnotherLoansNumbersIntoTheEscrow() public {
        uint256 victim = _active(30 * BNB);
        (, euint64 callBps,) = target.thresholdsOf(victim);
        euint64[4] memory secrets =
            [target.principalOf(victim), target.collateralOf(victim), target.debtOf(victim), callBps];
        for (uint256 i; i < secrets.length; ++i) {
            uint256 id = _openThief();
            evil.aim(secrets[i]);
            _expectForeign(id, 0);
            _expectForeign(id, 1);
            evil.mintHandle(0);
            vm.prank(thiefBorrower.addr);
            target.draw(id);
            evil.aim(secrets[i]);
            _expectForeign(id, 2);
        }
    }

    function test_isolation_aBorrowedHandleIsRefusedAsAnInputWithoutAProof() public {
        uint256 victim = _active(30 * BNB);
        evil.mintHandle(0);
        uint256 id = _openThief();
        externalEuint64 stolen = externalEuint64.wrap(euint64.unwrap(target.principalOf(victim)));
        vm.expectRevert();
        vm.prank(thiefBorrower.addr);
        target.postCollateral(id, stolen, "");
    }

    function test_isolation_anUnlistedTokenCannotOpenALoan() public {
        address[] memory tokens = new address[](2);
        (tokens[0], tokens[1]) = (address(cBNB), address(cUSD));
        target = new CalpixEscrow(tokens);
        externalEuint64 zero = externalEuint64.wrap(bytes32(0));
        CalpixEscrow.OpenParams memory p = CalpixEscrow.OpenParams({
            borrower: thiefBorrower.addr,
            auditor: address(0),
            auditorUntil: 0,
            collateralToken: address(evil),
            debtToken: address(cUSD),
            priceFeed: address(feed),
            cureWindow: 1,
            term: 1,
            maxPriceAge: 1 days,
            penaltyBps: 0
        });
        vm.expectRevert(CalpixEscrow.UnlistedToken.selector);
        vm.prank(thiefLender.addr);
        target.open(p, zero, zero, zero, zero, zero, zero, "");
        (p.collateralToken, p.debtToken) = (address(cBNB), address(evil));
        vm.expectRevert(CalpixEscrow.UnlistedToken.selector);
        vm.prank(thiefLender.addr);
        target.open(p, zero, zero, zero, zero, zero, zero, "");
    }

    function test_isolation_theListOnlyTakesContracts() public {
        address[] memory tokens = new address[](1);
        tokens[0] = stranger.addr;
        vm.expectRevert(CalpixEscrow.UnlistedToken.selector);
        new CalpixEscrow(tokens);
    }
}
