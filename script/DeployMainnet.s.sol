// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {CoprocessorConfig} from "@fhevm/solidity/lib/Impl.sol";
import {CalpixEscrow} from "../src/CalpixEscrow.sol";

contract DeployMainnet is Script {
    function run() external returns (CalpixEscrow escrow) {
        require(block.chainid == 56, "BSC mainnet only");
        require(vm.envBool("CONFIRM_MAINNET"), "set CONFIRM_MAINNET=true");
        CoprocessorConfig memory zama = ZamaConfig.getCoprocessorConfig();
        require(zama.ACLAddress.code.length > 0, "Zama ACL not deployed");
        require(zama.CoprocessorAddress.code.length > 0, "Zama coprocessor not deployed");
        require(zama.KMSVerifierAddress.code.length > 0, "Zama KMS verifier not deployed");

        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        escrow = new CalpixEscrow(vm.envAddress("CALPIX_TOKENS", ","));
        vm.stopBroadcast();
        console2.log("CalpixEscrow", address(escrow));
    }
}
