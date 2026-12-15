// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

/// Circle CCTP v2 TokenMessengerV2 (the one function Landfall uses).
interface ITokenMessengerV2 {
    function depositForBurnWithHook(
        uint256 amount,
        uint32 destinationDomain,
        bytes32 mintRecipient,
        address burnToken,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 minFinalityThreshold,
        bytes calldata hookData
    ) external;
}

/// What a depot reads from its factory: the fixed route every flush must take.
interface IDepotConfig {
    function usdc() external view returns (IERC20);
    function messenger() external view returns (ITokenMessengerV2);
    function stellarDomain() external view returns (uint32);
    function landfall() external view returns (bytes32);
}
