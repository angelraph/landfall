// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {IERC20, ITokenMessengerV2} from "./Interfaces.sol";
import {ChainConfig} from "./LandfallDepotFactory.sol";
import {MerchantDepot} from "./MerchantDepot.sol";

/// @title DepotFactoryV4
/// @notice One factory for every business. A deposit address belongs to one (Landfall contract, invoice,
///         refund address), so any business that opens a Landfall contract on Stellar can be paid from this
///         chain without deploying anything here.
/// @dev    Immutable, with no owner, fee, upgrade path or pause. The constructor takes no arguments and reads
///         ChainConfig by chain id, so the bytecode is identical everywhere. Deployed through the
///         deterministic CREATE2 deployer, it has the SAME address on every chain, and so has every deposit
///         address. The hook format is the one shared by every Landfall component.
contract DepotFactoryV4 {
    /// Circle's fast-transfer finality and the standard finality.
    uint32 public constant FAST = 1000;
    uint32 public constant STANDARD = 2000;

    IERC20 public immutable usdc;
    ITokenMessengerV2 public immutable messenger;
    /// CCTP domain of this chain (refund route) and of Stellar (destination).
    uint32 public immutable localDomain;
    uint32 public immutable stellarDomain;
    /// Upper bound on the fee any flusher may authorise, in 1/100 basis points of the amount.
    uint256 public immutable maxFeeBpsX100;

    error BadFinality();
    error BadLandfall();
    error FeeTooHigh(uint256 maxFee, uint256 cap);

    event DepotFlushed(
        bytes32 indexed landfall,
        uint64 indexed invoiceId,
        address indexed depot,
        address refundTo,
        uint256 amount,
        uint32 finality
    );

    constructor() {
        ChainConfig.Config memory c = ChainConfig.get(block.chainid);
        usdc = c.usdc;
        messenger = c.messenger;
        localDomain = c.localDomain;
        stellarDomain = ChainConfig.STELLAR_DOMAIN;
        maxFeeBpsX100 = ChainConfig.MAX_FEE_BPS_X100;
    }

    function salt(bytes32 landfall, uint64 invoiceId, address refundTo) public pure returns (bytes32) {
        return keccak256(abi.encode(landfall, invoiceId, refundTo));
    }

    /// @notice The deposit address, whether or not it is deployed yet.
    function depotAddress(bytes32 landfall, uint64 invoiceId, address refundTo) public view returns (address) {
        if (landfall == bytes32(0)) revert BadLandfall();
        bytes32 initHash =
            keccak256(abi.encodePacked(type(MerchantDepot).creationCode, abi.encode(landfall, invoiceId, refundTo)));
        return address(
            uint160(
                uint256(
                    keccak256(abi.encodePacked(bytes1(0xff), address(this), salt(landfall, invoiceId, refundTo), initHash))
                )
            )
        );
    }

    /// @notice Landfall hook: "LANDFALL" | v1 | invoice id (u64 BE) [| refund domain (u32 BE) | refund address (bytes32)].
    function hookData(uint64 invoiceId, address refundTo) public view returns (bytes memory) {
        if (refundTo == address(0)) return abi.encodePacked(bytes8("LANDFALL"), uint8(1), invoiceId);
        return abi.encodePacked(
            bytes8("LANDFALL"), uint8(1), invoiceId, localDomain, bytes32(uint256(uint160(refundTo)))
        );
    }

    /// @notice Deploy a depot without flushing it, so its `refundTo` can take the money back. Permissionless.
    function deploy(bytes32 landfall, uint64 invoiceId, address refundTo) public returns (address depot) {
        depot = depotAddress(landfall, invoiceId, refundTo);
        if (depot.code.length == 0) {
            new MerchantDepot{salt: salt(landfall, invoiceId, refundTo)}(landfall, invoiceId, refundTo);
        }
    }

    /// @notice Deploy (if needed) and flush a depot. Permissionless.
    /// @param maxFee Fee the flusher authorises for a fast transfer; must be 0 for standard finality.
    function flush(bytes32 landfall, uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality)
        external
        returns (address depot, uint256 amount)
    {
        if (finality != FAST && finality != STANDARD) revert BadFinality();
        depot = deploy(landfall, invoiceId, refundTo);
        uint256 cap = finality == FAST ? (usdc.balanceOf(depot) * maxFeeBpsX100) / 1_000_000 : 0;
        if (maxFee > cap) revert FeeTooHigh(maxFee, cap);
        amount = MerchantDepot(depot).flush(maxFee, finality, hookData(invoiceId, refundTo));
        emit DepotFlushed(landfall, invoiceId, depot, refundTo, amount, finality);
    }
}