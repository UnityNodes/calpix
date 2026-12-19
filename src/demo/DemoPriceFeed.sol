// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {IPriceFeed} from "../interfaces/IPriceFeed.sol";

contract DemoPriceFeed is IPriceFeed {
    uint8 public constant override decimals = 8;
    string public constant description = "DEMO BNB / USD, price set by hand";

    address public immutable owner;
    int256 private _answer;
    uint256 private _updatedAt;
    uint80 private _round;

    event PriceSet(int256 answer, uint80 round);

    error NotOwner();

    constructor(address owner_, int256 answer_) {
        owner = owner_;
        _set(answer_);
    }

    function set(int256 answer_) external {
        if (msg.sender != owner) revert NotOwner();
        _set(answer_);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (_round, _answer, _updatedAt, _updatedAt, _round);
    }

    function _set(int256 answer_) private {
        _answer = answer_;
        _updatedAt = block.timestamp;
        _round += 1;
        emit PriceSet(answer_, _round);
    }
}
