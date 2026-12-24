// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {LandfallDepotFactory} from "../src/LandfallDepotFactory.sol";

/// Deploys LandfallDepotFactory through the deterministic CREATE2 deployer, so it gets the same address
/// on every chain. Run once per chain:
///   forge script script/DeployEverywhere.s.sol --rpc-url <chain rpc> --broadcast --private-key $KEY
/// Re-running on a chain where it already exists is a no-op.
contract DeployEverywhere is Script {
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    bytes32 constant SALT = keccak256("landfall.depot-factory.v3");

    function predicted() public pure returns (address) {
        bytes32 h = keccak256(type(LandfallDepotFactory).creationCode);
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), CREATE2_DEPLOYER, SALT, h)))));
    }

    function run() external returns (address factory) {
        factory = predicted();
        if (factory.code.length > 0) {
            console.log("Already deployed on chain", block.chainid, factory);
            return factory;
        }
        vm.startBroadcast();
        (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(SALT, type(LandfallDepotFactory).creationCode));
        vm.stopBroadcast();
        require(ok && factory.code.length > 0, "CREATE2 deploy failed");
        console.log("LandfallDepotFactory on chain", block.chainid, factory);
    }
}
