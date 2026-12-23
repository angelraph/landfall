// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {IERC20, ITokenMessengerV2} from "./Interfaces.sol";
import {DepotFactory} from "./DepotFactory.sol";

/// @title ChainConfig
/// @notice Circle CCTP v2 addresses and the Landfall contract for every supported chain, by chain id.
///         All Circle addresses were checked on-chain on 23 Dec 2026.
library ChainConfig {
    error UnsupportedChain(uint256 chainId);
    error LandfallNotConfigured(uint256 chainId);

    uint32 internal constant STELLAR_DOMAIN = 27;
    /// 2 basis points, in 1/100 bps: the most any flusher may pay Circle for a fast transfer.
    uint256 internal constant MAX_FEE_BPS_X100 = 200;

    // Landfall on Stellar, as the 32-byte contract id.
    bytes32 internal constant LANDFALL_TESTNET = 0xa96ff2a5665adeeaf864fc62ab5c974a09ccb154a2cd3385a2bb8b66898cdf86;
    /// Set when the mainnet contract is deployed; until then mainnet chains refuse to deploy.
    bytes32 internal constant LANDFALL_MAINNET = bytes32(0);

    address internal constant TESTNET_MESSENGER = 0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA;
    address internal constant MAINNET_MESSENGER = 0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d;

    struct Config {
        IERC20 usdc;
        ITokenMessengerV2 messenger;
        uint32 localDomain;
        bytes32 landfall;
    }

    function get(uint256 chainId) internal pure returns (Config memory c) {
        if (chainId == 84532) c = Config(IERC20(0x036CbD53842c5426634e7929541eC2318f3dCF7e), ITokenMessengerV2(TESTNET_MESSENGER), 6, LANDFALL_TESTNET); // Base Sepolia
        else if (chainId == 421614) c = Config(IERC20(0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d), ITokenMessengerV2(TESTNET_MESSENGER), 3, LANDFALL_TESTNET); // Arbitrum Sepolia
        else if (chainId == 11155111) c = Config(IERC20(0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238), ITokenMessengerV2(TESTNET_MESSENGER), 0, LANDFALL_TESTNET); // Ethereum Sepolia
        else if (chainId == 8453) c = Config(IERC20(0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913), ITokenMessengerV2(MAINNET_MESSENGER), 6, LANDFALL_MAINNET); // Base
        else if (chainId == 42161) c = Config(IERC20(0xaf88d065e77c8cC2239327C5EDb3A432268e5831), ITokenMessengerV2(MAINNET_MESSENGER), 3, LANDFALL_MAINNET); // Arbitrum One
        else revert UnsupportedChain(chainId);
        if (c.landfall == bytes32(0)) revert LandfallNotConfigured(chainId);
    }
}

/// @title LandfallDepotFactory
/// @notice The DepotFactory every chain gets. Its constructor takes no arguments and reads its settings
///         from ChainConfig by chain id, so its bytecode is identical everywhere. Deployed through the
///         deterministic CREATE2 deployer (0x4e59b44847b379578588920cA78FbF26c0B4956C) with one salt, it
///         lands at the SAME address on every chain, and so does each invoice's deposit address:
///         a payer can send USDC on Base, Arbitrum or Ethereum to one address.
contract LandfallDepotFactory is DepotFactory {
    constructor()
        DepotFactory(
            ChainConfig.get(block.chainid).usdc,
            ChainConfig.get(block.chainid).messenger,
            ChainConfig.get(block.chainid).localDomain,
            ChainConfig.STELLAR_DOMAIN,
            ChainConfig.get(block.chainid).landfall,
            ChainConfig.MAX_FEE_BPS_X100
        )
    {}
}
