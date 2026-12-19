// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ConfidentialToken} from "../../src/mocks/ConfidentialToken.sol";

contract TokenWithDecimals is ConfidentialToken {
    uint8 private immutable _decimals;

    constructor(string memory name_, uint8 decimals_) ConfidentialToken(name_, name_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }
}
