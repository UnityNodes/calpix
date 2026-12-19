// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {DemoFeeds} from "../src/demo/DemoFeeds.sol";

contract DeployDemoFeed is Script {
    function run() external returns (DemoFeeds feeds) {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        feeds = new DemoFeeds();
        address feed = address(feeds.create(600e8));
        vm.stopBroadcast();
        console2.log("DemoFeeds", address(feeds));
        console2.log("DemoPriceFeed", feed);
    }
}
