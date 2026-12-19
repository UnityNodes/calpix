// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {DemoFeeds} from "../src/demo/DemoFeeds.sol";
import {DemoPriceFeed} from "../src/demo/DemoPriceFeed.sol";

contract DemoPriceFeedTest is Test {
    function test_onlyOwnerSetsAndRoundAdvances() public {
        DemoPriceFeed feed = new DemoPriceFeed(address(this), 600e8);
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

    function test_factory_givesEachCallerTheirOwnFeed() public {
        DemoFeeds feeds = new DemoFeeds();
        DemoPriceFeed mine = feeds.create(600e8);
        assertEq(mine.owner(), address(this));
        mine.set(500e8);
        vm.expectRevert(DemoFeeds.AlreadyCreated.selector);
        feeds.create(1);
        vm.prank(address(0xBEEF));
        DemoPriceFeed theirs = feeds.create(700e8);
        assertEq(theirs.owner(), address(0xBEEF));
        vm.expectRevert(DemoPriceFeed.NotOwner.selector);
        theirs.set(1);
    }
}
