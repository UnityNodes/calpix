// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {DemoPriceFeed} from "../src/demo/DemoPriceFeed.sol";

contract DeployDemoFeed is Script {
    function run() external returns (DemoPriceFeed feed) {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        feed = new DemoPriceFeed(600e8);
        vm.stopBroadcast();
        console2.log("DemoPriceFeed", address(feed));
    }
}
