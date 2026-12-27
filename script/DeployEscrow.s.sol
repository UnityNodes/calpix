// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";

contract DeployEscrow is Script {
    function run() external returns (CalpixEscrow escrow) {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        escrow = new CalpixEscrow(vm.envAddress("CALPIX_TOKENS", ","));
        vm.stopBroadcast();
        console2.log("CalpixEscrow", address(escrow));
    }
}
