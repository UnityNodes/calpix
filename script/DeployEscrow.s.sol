// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";

contract DeployEscrow is Script {
    uint256 constant MAX_PRICE_AGE = 1 days;

    function run() external returns (CalpixEscrow escrow) {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        escrow = new CalpixEscrow(MAX_PRICE_AGE);
        vm.stopBroadcast();
        console2.log("CalpixEscrow", address(escrow));
    }
}
