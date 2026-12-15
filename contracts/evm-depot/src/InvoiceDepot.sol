// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {IERC20, ITokenMessengerV2, IDepotConfig} from "./Interfaces.sol";

/// @title InvoiceDepot
/// @notice A deposit address for one Landfall invoice (and, optionally, one payer's refund address).
///         The payer just sends USDC here. Anyone can flush it: the whole balance is burned through
///         Circle CCTP v2 to the Landfall contract on Stellar, with the invoice id in the hook.
/// @dev    Deployed by DepotFactory with CREATE2, so its address is known before deployment.
///         It holds no admin keys. The only parties with power over it:
///         - the factory, which triggers flush with fee and finality bounded by the factory's rules;
///         - `refundTo` (if set), which may pull funds back out before they are flushed.
contract InvoiceDepot {
    address public immutable factory;
    uint64 public immutable invoiceId;
    /// @notice Payer's address on this chain for refunds of any overpayment. Zero = Stellar-only refunds.
    address public immutable refundTo;

    error OnlyFactory();
    error OnlyRefundTo();
    error NothingToFlush();

    event Flushed(uint64 indexed invoiceId, uint256 amount, uint256 maxFee, uint32 minFinalityThreshold);
    event Withdrawn(address indexed token, address indexed to, uint256 amount);

    constructor(uint64 invoiceId_, address refundTo_) {
        factory = msg.sender;
        invoiceId = invoiceId_;
        refundTo = refundTo_;
    }

    /// @notice Burn the depot's full USDC balance to Landfall. Called through the factory, which
    ///         bounds the fee; token, messenger, destination and recipient come from the factory's immutables.
    function flush(uint256 maxFee, uint32 minFinalityThreshold, bytes calldata hookData)
        external
        returns (uint256 amount)
    {
        if (msg.sender != factory) revert OnlyFactory();
        IDepotConfig cfg = IDepotConfig(factory);
        IERC20 usdc = cfg.usdc();
        ITokenMessengerV2 messenger = cfg.messenger();
        bytes32 landfall = cfg.landfall();
        amount = usdc.balanceOf(address(this));
        if (amount == 0) revert NothingToFlush();
        usdc.approve(address(messenger), amount);
        // Landfall is both mint recipient and destination caller: only Landfall can complete it.
        messenger.depositForBurnWithHook(
            amount, cfg.stellarDomain(), landfall, address(usdc), landfall, maxFee, minFinalityThreshold, hookData
        );
        emit Flushed(invoiceId, amount, maxFee, minFinalityThreshold);
    }

    /// @notice Escape hatch: the payer named in `refundTo` can take back any token before a flush.
    function withdraw(IERC20 token, uint256 amount) external {
        if (refundTo == address(0) || msg.sender != refundTo) revert OnlyRefundTo();
        require(token.transfer(refundTo, amount), "transfer failed");
        emit Withdrawn(address(token), refundTo, amount);
    }
}
