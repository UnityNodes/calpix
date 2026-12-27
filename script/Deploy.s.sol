// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";
import {ConfidentialWBNB} from "../src/ConfidentialWBNB.sol";

contract Deploy is Script {
    address constant WBNB = 0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd;

    function run() external returns (CalpixEscrow escrow, ConfidentialWBNB cwbnb) {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        cwbnb = new ConfidentialWBNB(IERC20(WBNB));
        address[] memory tokens = new address[](2);
        (tokens[0], tokens[1]) = (address(cwbnb), vm.envAddress("DEBT_TOKEN"));
        escrow = new CalpixEscrow(tokens);
        vm.stopBroadcast();
        console2.log("ConfidentialWBNB", address(cwbnb));
        console2.log("CalpixEscrow", address(escrow));
    }
}
