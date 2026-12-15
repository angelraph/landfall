// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {DepotFactory} from "../src/DepotFactory.sol";
import {InvoiceDepot} from "../src/InvoiceDepot.sol";
import {IERC20, ITokenMessengerV2} from "../src/Interfaces.sol";

contract MockUSDC {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amt) external {
        balanceOf[to] += amt;
    }

    function transfer(address to, uint256 amt) external returns (bool) {
        balanceOf[msg.sender] -= amt;
        balanceOf[to] += amt;
        return true;
    }

    function approve(address s, uint256 amt) external returns (bool) {
        allowance[msg.sender][s] = amt;
        return true;
    }

    function transferFrom(address f, address t, uint256 amt) external returns (bool) {
        allowance[f][msg.sender] -= amt;
        balanceOf[f] -= amt;
        balanceOf[t] += amt;
        return true;
    }
}

/// Records the burn and pulls the tokens like Circle's TokenMessengerV2 does.
contract MockMessenger {
    struct Burn {
        uint256 amount;
        uint32 domain;
        bytes32 recipient;
        address token;
        bytes32 caller;
        uint256 maxFee;
        uint32 finality;
        bytes hook;
        address from;
    }

    Burn public last;
    uint256 public burns;

    function depositForBurnWithHook(
        uint256 amount,
        uint32 domain,
        bytes32 recipient,
        address token,
        bytes32 caller,
        uint256 maxFee,
        uint32 finality,
        bytes calldata hook
    ) external {
        require(maxFee < amount, "fee >= amount");
        MockUSDC(token).transferFrom(msg.sender, address(this), amount);
        last = Burn(amount, domain, recipient, token, caller, maxFee, finality, hook, msg.sender);
        burns++;
    }

    function lastHook() external view returns (bytes memory) {
        return last.hook;
    }
}

contract DepotFactoryTest is Test {
    bytes32 constant LANDFALL = 0xa96ff2a5665adeeaf864fc62ab5c974a09ccb154a2cd3385a2bb8b66898cdf86;
    address constant PAYER = 0xD771555b69D404A3bd119bDFb506E86151da7E00;

    MockUSDC usdc;
    MockMessenger messenger;
    DepotFactory factory;

    function setUp() public {
        usdc = new MockUSDC();
        messenger = new MockMessenger();
        // fee cap 2 bps (200 in 1/100 bps)
        factory = new DepotFactory(IERC20(address(usdc)), ITokenMessengerV2(address(messenger)), 6, 27, LANDFALL, 200);
    }

    function test_hookMatchesTypeScriptAndStellarFormat() public view {
        // Exact hook bytes the TypeScript client produced for the live testnet round trip (invoice #4).
        assertEq(
            factory.hookData(4, PAYER),
            hex"4c414e4446414c4c01000000000000000400000006000000000000000000000000d771555b69d404a3bd119bdfb506e86151da7e00"
        );
        assertEq(factory.hookData(4, PAYER).length, 53);
        assertEq(factory.hookData(7, address(0)), hex"4c414e4446414c4c010000000000000007");
        assertEq(factory.hookData(7, address(0)).length, 17);
    }

    function test_addressIsPredictableAndStable() public {
        address predicted = factory.depotAddress(42, PAYER);
        assertEq(predicted.code.length, 0);
        usdc.mint(predicted, 100e6);
        (address depot,) = factory.flush(42, PAYER, 0, 2000);
        assertEq(depot, predicted);
        assertGt(depot.code.length, 0);
        // Different invoice or refund address → different deposit address.
        assertTrue(factory.depotAddress(43, PAYER) != predicted);
        assertTrue(factory.depotAddress(42, address(0)) != predicted);
    }

    function test_flushBurnsWholeBalanceToLandfall() public {
        address d = factory.depotAddress(9, PAYER);
        usdc.mint(d, 123_456_789);
        (, uint256 amount) = factory.flush(9, PAYER, 0, 2000);
        assertEq(amount, 123_456_789);
        assertEq(usdc.balanceOf(d), 0);
        (uint256 a, uint32 dom, bytes32 rcpt, address tok, bytes32 caller, uint256 fee, uint32 fin,, address from) =
            messenger.last();
        assertEq(a, 123_456_789);
        assertEq(dom, 27);
        assertEq(rcpt, LANDFALL);
        assertEq(caller, LANDFALL);
        assertEq(tok, address(usdc));
        assertEq(fee, 0);
        assertEq(fin, 2000);
        assertEq(from, d);
        assertEq(messenger.lastHook(), factory.hookData(9, PAYER));
    }

    function test_canFlushAgainAfterNewDeposit() public {
        address d = factory.depotAddress(1, address(0));
        usdc.mint(d, 5e6);
        factory.flush(1, address(0), 0, 2000);
        usdc.mint(d, 7e6);
        (, uint256 amount) = factory.flush(1, address(0), 0, 2000);
        assertEq(amount, 7e6);
        assertEq(messenger.burns(), 2);
    }

    function test_fastFeeIsCapped() public {
        address d = factory.depotAddress(2, PAYER);
        usdc.mint(d, 100e6); // cap = 100e6 * 200 / 1e6 = 20_000 (0.02 USDC)
        vm.expectRevert(abi.encodeWithSelector(DepotFactory.FeeTooHigh.selector, 20_001, 20_000));
        factory.flush(2, PAYER, 20_001, 1000);
        (, uint256 amount) = factory.flush(2, PAYER, 20_000, 1000);
        assertEq(amount, 100e6);
    }

    function test_standardFinalityAllowsNoFee() public {
        address d = factory.depotAddress(3, PAYER);
        usdc.mint(d, 1e6);
        vm.expectRevert(abi.encodeWithSelector(DepotFactory.FeeTooHigh.selector, 1, 0));
        factory.flush(3, PAYER, 1, 2000);
    }

    function test_rejectsUnknownFinality() public {
        vm.expectRevert(DepotFactory.BadFinality.selector);
        factory.flush(3, PAYER, 0, 1500);
    }

    function test_emptyDepotCannotFlush() public {
        vm.expectRevert(InvoiceDepot.NothingToFlush.selector);
        factory.flush(5, PAYER, 0, 2000);
    }

    function test_onlyFactoryCanFlushDepot() public {
        address d = factory.depotAddress(6, PAYER);
        usdc.mint(d, 1e6);
        factory.flush(6, PAYER, 0, 2000); // deploys it
        usdc.mint(d, 1e6);
        vm.expectRevert(InvoiceDepot.OnlyFactory.selector);
        InvoiceDepot(d).flush(0, 2000, "");
    }

    function test_refundToCanRecoverBeforeFlush() public {
        address d = factory.depotAddress(8, PAYER);
        usdc.mint(d, 1e6);
        factory.flush(8, PAYER, 0, 2000);
        usdc.mint(d, 3e6); // a second deposit, not flushed yet
        vm.prank(address(0xBEEF));
        vm.expectRevert(InvoiceDepot.OnlyRefundTo.selector);
        InvoiceDepot(d).withdraw(IERC20(address(usdc)), 3e6);
        vm.prank(PAYER);
        InvoiceDepot(d).withdraw(IERC20(address(usdc)), 3e6);
        assertEq(usdc.balanceOf(PAYER), 3e6);
    }

    function test_noRefundAddressMeansNoWithdraw() public {
        address d = factory.depotAddress(10, address(0));
        usdc.mint(d, 1e6);
        factory.flush(10, address(0), 0, 2000);
        usdc.mint(d, 1e6);
        vm.prank(address(0));
        vm.expectRevert(InvoiceDepot.OnlyRefundTo.selector);
        InvoiceDepot(d).withdraw(IERC20(address(usdc)), 1e6);
    }

    function testFuzz_flushMovesEverything(uint64 id, address refundTo, uint96 amt, uint256 fee) public {
        vm.assume(amt > 0);
        address d = factory.depotAddress(id, refundTo);
        usdc.mint(d, amt);
        uint256 cap = (uint256(amt) * 200) / 1_000_000;
        fee = bound(fee, 0, cap);
        vm.assume(fee < amt);
        (address depot, uint256 amount) = factory.flush(id, refundTo, fee, 1000);
        assertEq(depot, d);
        assertEq(amount, amt);
        assertEq(usdc.balanceOf(d), 0);
        assertEq(usdc.balanceOf(address(messenger)), amt);
    }
}

/// Runs against the real Circle TokenMessengerV2 on a Base Sepolia fork: `forge test --fork-url base_sepolia`.
contract DepotForkTest is Test {
    address constant USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address constant MESSENGER = 0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA;
    bytes32 constant LANDFALL = 0xa96ff2a5665adeeaf864fc62ab5c974a09ccb154a2cd3385a2bb8b66898cdf86;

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

    function test_fork_realMessengerAcceptsDepotBurn() public {
        if (block.chainid != 84532) return; // only meaningful on a Base Sepolia fork
        DepotFactory f = new DepotFactory(IERC20(USDC), ITokenMessengerV2(MESSENGER), 6, 27, LANDFALL, 200);
        address d = f.depotAddress(77, address(this));
        deal(USDC, d, 3e6);
        vm.recordLogs();
        (, uint256 amount) = f.flush(77, address(this), 0, 2000);
        assertEq(amount, 3e6);
        assertEq(IERC20(USDC).balanceOf(d), 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool seen;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter == MESSENGER && logs[i].topics[0] == DepositForBurn.selector) seen = true;
        }
        assertTrue(seen, "DepositForBurn not emitted by Circle's messenger");
    }
}
