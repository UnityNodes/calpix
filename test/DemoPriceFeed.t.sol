// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {DemoPriceFeed} from "../src/demo/DemoPriceFeed.sol";

contract DemoPriceFeedTest is Test {
    function test_onlyOwnerSetsAndRoundAdvances() public {
        DemoPriceFeed feed = new DemoPriceFeed(600e8);
        vm.warp(1000);
        feed.set(500e8);
        (uint80 round, int256 answer,, uint256 updatedAt,) = feed.latestRoundData();
        assertEq(round, 2);
        assertEq(answer, 500e8);
        assertEq(updatedAt, 1000);
        vm.prank(address(0xBEEF));
        vm.expectRevert(DemoPriceFeed.NotOwner.selector);
        feed.set(1);
    }
}
