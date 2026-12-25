// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// A worthless token that calls itself USDC, as scammers do. Used on Base Sepolia only, so that the site's
/// "Check a payment" page can be tested, and shown, against a real fake.
contract FakeUsdc {
    string public constant name = "USD Coin";
    string public constant symbol = "USDC";
    uint8 public constant decimals = 6;
    mapping(address => uint256) public balanceOf;

    event Transfer(address indexed from, address indexed to, uint256 value);

    constructor() {
        balanceOf[msg.sender] = 1_000_000e6;
        emit Transfer(address(0), msg.sender, 1_000_000e6);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        balanceOf[msg.sender] -= value;
        balanceOf[to] += value;
        emit Transfer(msg.sender, to, value);
        return true;
    }
}
