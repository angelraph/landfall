// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {IERC20, ITokenMessengerV2} from "./Interfaces.sol";

/// What a depot reads from its factory: the parts of the route that are the same for every business.
interface IMerchantDepotConfig {
    function usdc() external view returns (IERC20);
    function messenger() external view returns (ITokenMessengerV2);
    function stellarDomain() external view returns (uint32);
}

/// @title MerchantDepot
/// @notice A deposit address for one invoice of one business. The payer just sends USDC here; anyone can
///         flush it through Circle CCTP v2 to that business's Landfall contract on Stellar.
/// @dev    Like InvoiceDepot, but the Landfall contract is part of the deposit address instead of being
///         fixed in the factory. No admin keys. The only parties with power over it:
///         - the factory, which triggers flush with fee and finality bounded by the factory's rules;
///         - `refundTo` (if set), which may pull funds back out before they are flushed.
contract MerchantDepot {
    address public immutable factory;
    /// @notice The business's Landfall contract on Stellar, as its 32-byte contract id.
    bytes32 public immutable landfall;
    uint64 public immutable invoiceId;
    /// @notice Payer's address on this chain for refunds of any overpayment. Zero = Stellar-only refunds.
    address public immutable refundTo;

    error OnlyFactory();
    error OnlyRefundTo();
    error NothingToFlush();
    error TokenCallFailed();

    event Withdrawn(address indexed token, address indexed to, uint256 amount);

    constructor(bytes32 landfall_, uint64 invoiceId_, address refundTo_) {
        factory = msg.sender;
        landfall = landfall_;
        invoiceId = invoiceId_;
        refundTo = refundTo_;
    }

    /// @notice Burn the depot's full USDC balance to the business's Landfall contract.
    function flush(uint256 maxFee, uint32 minFinalityThreshold, bytes calldata hookData)
        external
        returns (uint256 amount)
    {
        if (msg.sender != factory) revert OnlyFactory();
        IMerchantDepotConfig cfg = IMerchantDepotConfig(factory);
        IERC20 usdc = cfg.usdc();
        ITokenMessengerV2 messenger = cfg.messenger();
        amount = usdc.balanceOf(address(this));
        if (amount == 0) revert NothingToFlush();
        if (!usdc.approve(address(messenger), amount)) revert TokenCallFailed();
        // Landfall is both mint recipient and destination caller: only it can complete the transfer.
        messenger.depositForBurnWithHook(
            amount, cfg.stellarDomain(), landfall, address(usdc), landfall, maxFee, minFinalityThreshold, hookData
        );
    }

    /// @notice Escape hatch: the payer named in `refundTo` can take back any token before a flush.
    function withdraw(IERC20 token, uint256 amount) external {
        if (refundTo == address(0) || msg.sender != refundTo) revert OnlyRefundTo();
        if (!token.transfer(refundTo, amount)) revert TokenCallFailed();
        emit Withdrawn(address(token), refundTo, amount);
    }
}