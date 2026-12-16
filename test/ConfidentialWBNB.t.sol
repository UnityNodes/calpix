// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {ConfidentialWBNB} from "../src/ConfidentialWBNB.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

contract ConfidentialWBNBTest is TestFhevm {
    function test_wrap_turnsOneWbnbIntoOneMillionUnits() public {
        MockERC20 wbnb = new MockERC20();
        ConfidentialWBNB cwbnb = new ConfidentialWBNB(wbnb);
        Account memory alice = makeAccount("alice");
        wbnb.mint(alice.addr, 3 ether);

        vm.prank(alice.addr);
        wbnb.approve(address(cwbnb), 3 ether);
        vm.prank(alice.addr);
        cwbnb.wrap(alice.addr, 3 ether);

        assertEq(cwbnb.decimals(), 6);
        assertEq(cwbnb.rate(), 1e12);
        assertEq(decrypt(cwbnb.confidentialBalanceOf(alice.addr), address(cwbnb), alice.key), 3e6);
    }
}
