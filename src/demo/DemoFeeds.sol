// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {DemoPriceFeed} from "./DemoPriceFeed.sol";

contract DemoFeeds {
    mapping(address => DemoPriceFeed) public feedOf;

    event FeedCreated(address indexed owner, address feed);

    error AlreadyCreated();

    function create(int256 answer) external returns (DemoPriceFeed feed) {
        if (address(feedOf[msg.sender]) != address(0)) revert AlreadyCreated();
        feed = new DemoPriceFeed(msg.sender, answer);
        feedOf[msg.sender] = feed;
        emit FeedCreated(msg.sender, address(feed));
    }
}
