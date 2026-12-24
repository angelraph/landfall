// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {LandfallDepotFactory, ChainConfig} from "../src/LandfallDepotFactory.sol";
import {IERC20} from "../src/Interfaces.sol";

contract LandfallDepotFactoryTest is Test {
    bytes32 constant SALT = keccak256("landfall.depot-factory.v3");
    bytes32 constant LANDFALL_TESTNET = 0xa96ff2a5665adeeaf864fc62ab5c974a09ccb154a2cd3385a2bb8b66898cdf86;
    bytes32 constant LANDFALL_MAINNET = 0xe03cf22895377630978192fca8f046acf1901f461305d861be94d2f78eb47aad;
    address constant PAYER = 0xD771555b69D404A3bd119bDFb506E86151da7E00;

    function test_configPerChain() public {
        vm.chainId(84532);
        LandfallDepotFactory base = new LandfallDepotFactory();
        assertEq(address(base.usdc()), 0x036CbD53842c5426634e7929541eC2318f3dCF7e);
        assertEq(address(base.messenger()), 0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA);
        assertEq(base.localDomain(), 6);
        assertEq(base.stellarDomain(), 27);
        assertEq(base.landfall(), LANDFALL_TESTNET);
        assertEq(base.maxFeeBpsX100(), 200);

        vm.chainId(421614);
        LandfallDepotFactory arb = new LandfallDepotFactory();
        assertEq(address(arb.usdc()), 0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d);
        assertEq(arb.localDomain(), 3);

        vm.chainId(11155111);
        LandfallDepotFactory eth = new LandfallDepotFactory();
        assertEq(address(eth.usdc()), 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238);
        assertEq(eth.localDomain(), 0);
    }

    function test_sameFactoryAndDepotAddressOnEveryChain() public {
        uint256[5] memory chains = [uint256(84532), 421614, 11155111, 8453, 42161];
        address firstFactory;
        address firstDepot;
        address firstDepotNoRefund;
        for (uint256 i; i < chains.length; i++) {
            uint256 snap = vm.snapshotState();
            vm.chainId(chains[i]);
            LandfallDepotFactory f = new LandfallDepotFactory{salt: SALT}();
            if (i == 0) {
                firstFactory = address(f);
                firstDepot = f.depotAddress(42, PAYER);
                firstDepotNoRefund = f.depotAddress(42, address(0));
            } else {
                assertEq(address(f), firstFactory, "factory address differs between chains");
                assertEq(f.depotAddress(42, PAYER), firstDepot, "deposit address differs between chains");
                assertEq(f.depotAddress(42, address(0)), firstDepotNoRefund);
            }
            vm.revertToState(snap);
        }
    }

    function test_refundRouteCarriesTheLocalDomain() public {
        vm.chainId(421614);
        LandfallDepotFactory f = new LandfallDepotFactory();
        // "LANDFALL" | v1 | id 9 | domain 3 (Arbitrum) | refund address
        assertEq(
            f.hookData(9, PAYER),
            hex"4c414e4446414c4c01000000000000000900000003000000000000000000000000d771555b69d404a3bd119bdfb506e86151da7e00"
        );
    }

    function test_unknownChainRefuses() public {
        vm.chainId(1);
        vm.expectRevert(abi.encodeWithSelector(ChainConfig.UnsupportedChain.selector, 1));
        new LandfallDepotFactory();
    }

    function test_mainnetConfig() public {
        vm.chainId(8453);
        LandfallDepotFactory base = new LandfallDepotFactory();
        assertEq(address(base.usdc()), 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913);
        assertEq(address(base.messenger()), 0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d);
        assertEq(base.localDomain(), 6);
        assertEq(base.landfall(), LANDFALL_MAINNET);

        vm.chainId(42161);
        LandfallDepotFactory arb = new LandfallDepotFactory();
        assertEq(address(arb.usdc()), 0xaf88d065e77c8cC2239327C5EDb3A432268e5831);
        assertEq(address(arb.messenger()), 0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d);
        assertEq(arb.localDomain(), 3);
        assertEq(arb.landfall(), LANDFALL_MAINNET);
    }
}

/// Real Circle contracts: forge test --match-contract LandfallDepotForkTest --fork-url <rpc>
contract LandfallDepotForkTest is Test {
    event DepositForBurn(
        address indexed burnToken,
        uint256 amount,
        address indexed depositor,
        bytes32 mintRecipient,
        uint32 destinationDomain,
        bytes32 destinationTokenMessenger,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 indexed minFinalityThreshold,
        bytes hookData
    );

    function test_fork_flushThroughRealMessenger() public {
        if (block.chainid != 84532 && block.chainid != 421614 && block.chainid != 11155111 && block.chainid != 8453 && block.chainid != 42161) return;
        LandfallDepotFactory f = new LandfallDepotFactory();
        address d = f.depotAddress(77, address(this));
        deal(address(f.usdc()), d, 3e6);
        vm.recordLogs();
        (, uint256 amount) = f.flush(77, address(this), 0, 2000);
        assertEq(amount, 3e6);
        assertEq(IERC20(f.usdc()).balanceOf(d), 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool seen;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter == address(f.messenger()) && logs[i].topics[0] == DepositForBurn.selector) seen = true;
        }
        assertTrue(seen, "DepositForBurn not emitted by Circle's messenger");
    }
}
