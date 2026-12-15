// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {DepotFactory} from "../src/DepotFactory.sol";
import {IERC20, ITokenMessengerV2} from "../src/Interfaces.sol";

/// forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --private-key $KEY
/// Env: USDC, MESSENGER, LOCAL_DOMAIN, LANDFALL (bytes32), MAX_FEE_BPS_X100 (default 200 = 2 bps)
contract Deploy is Script {
    function run() external returns (DepotFactory f) {
        vm.startBroadcast();
        f = new DepotFactory(
            IERC20(vm.envAddress("USDC")),
            ITokenMessengerV2(vm.envAddress("MESSENGER")),
            uint32(vm.envUint("LOCAL_DOMAIN")),
            27,
            vm.envBytes32("LANDFALL"),
            vm.envOr("MAX_FEE_BPS_X100", uint256(200))
        );
        vm.stopBroadcast();
        console.log("DepotFactory", address(f));
    }
}
