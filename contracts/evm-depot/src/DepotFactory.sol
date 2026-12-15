// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {IERC20, ITokenMessengerV2} from "./Interfaces.sol";
import {InvoiceDepot} from "./InvoiceDepot.sol";

/// @title DepotFactory
/// @notice One per EVM chain. Gives every Landfall invoice a plain USDC deposit address on this chain
///         and lets anyone flush it to Stellar through Circle CCTP v2.
/// @dev    Everything is immutable: there is no owner, no upgrade path and no pause.
contract DepotFactory {
    /// Circle's fast-transfer finality and the standard finality.
    uint32 public constant FAST = 1000;
    uint32 public constant STANDARD = 2000;

    IERC20 public immutable usdc;
    ITokenMessengerV2 public immutable messenger;
    /// CCTP domain of this chain (refund route) and of Stellar (destination).
    uint32 public immutable localDomain;
    uint32 public immutable stellarDomain;
    /// Landfall contract id on Stellar, as bytes32.
    bytes32 public immutable landfall;
    /// Upper bound on the fee any flusher may authorise, in 1/100 basis points of the amount.
    uint256 public immutable maxFeeBpsX100;

    error BadFinality();
    error FeeTooHigh(uint256 maxFee, uint256 cap);

    event DepotFlushed(
        uint64 indexed invoiceId, address indexed depot, address indexed refundTo, uint256 amount, uint32 finality
    );

    constructor(
        IERC20 usdc_,
        ITokenMessengerV2 messenger_,
        uint32 localDomain_,
        uint32 stellarDomain_,
        bytes32 landfall_,
        uint256 maxFeeBpsX100_
    ) {
        usdc = usdc_;
        messenger = messenger_;
        localDomain = localDomain_;
        stellarDomain = stellarDomain_;
        landfall = landfall_;
        maxFeeBpsX100 = maxFeeBpsX100_;
    }

    function salt(uint64 invoiceId, address refundTo) public pure returns (bytes32) {
        return keccak256(abi.encode(invoiceId, refundTo));
    }

    /// @notice The deposit address for (invoice, refund address), whether or not it is deployed yet.
    function depotAddress(uint64 invoiceId, address refundTo) public view returns (address) {
        bytes32 initHash = keccak256(abi.encodePacked(type(InvoiceDepot).creationCode, abi.encode(invoiceId, refundTo)));
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), salt(invoiceId, refundTo), initHash)))));
    }

    /// @notice Landfall hook: "LANDFALL" | v1 | invoice id (u64 BE) [| refund domain (u32 BE) | refund address (bytes32)].
    function hookData(uint64 invoiceId, address refundTo) public view returns (bytes memory) {
        if (refundTo == address(0)) return abi.encodePacked(bytes8("LANDFALL"), uint8(1), invoiceId);
        return abi.encodePacked(
            bytes8("LANDFALL"), uint8(1), invoiceId, localDomain, bytes32(uint256(uint160(refundTo)))
        );
    }

    /// @notice Deploy (if needed) and flush a depot. Permissionless.
    /// @param maxFee Fee the flusher authorises for a fast transfer; must be 0 for standard finality.
    function flush(uint64 invoiceId, address refundTo, uint256 maxFee, uint32 finality)
        external
        returns (address depot, uint256 amount)
    {
        if (finality != FAST && finality != STANDARD) revert BadFinality();
        depot = depotAddress(invoiceId, refundTo);
        if (depot.code.length == 0) {
            new InvoiceDepot{salt: salt(invoiceId, refundTo)}(invoiceId, refundTo);
        }
        uint256 balance = usdc.balanceOf(depot);
        uint256 cap = finality == FAST ? (balance * maxFeeBpsX100) / 1_000_000 : 0;
        if (maxFee > cap) revert FeeTooHigh(maxFee, cap);
        amount = InvoiceDepot(depot).flush(maxFee, finality, hookData(invoiceId, refundTo));
        emit DepotFlushed(invoiceId, depot, refundTo, amount, finality);
    }
}
