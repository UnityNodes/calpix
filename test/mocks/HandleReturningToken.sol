// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract HandleReturningToken is ZamaMultiChainConfig {
    euint64 private _handle;

    function decimals() external pure returns (uint8) {
        return 6;
    }

    function aim(euint64 handle) external {
        _handle = handle;
    }

    function mintHandle(uint64 value) external {
        _handle = FHE.asEuint64(value);
        FHE.allowThis(_handle);
    }

    function confidentialTransferFrom(address, address, euint64) external returns (euint64) {
        if (FHE.isAllowed(_handle, address(this))) FHE.allowTransient(_handle, msg.sender);
        return _handle;
    }

    function confidentialTransfer(address, euint64 amount) external pure returns (euint64) {
        return amount;
    }
}
