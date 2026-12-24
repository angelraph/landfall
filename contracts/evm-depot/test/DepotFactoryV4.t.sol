// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {MockUSDC, MockMessenger} from "./DepotFactory.t.sol";
import {DepotFactoryV4} from "../src/DepotFactoryV4.sol";
import {MerchantDepot} from "../src/MerchantDepot.sol";
import {ChainConfig} from "../src/LandfallDepotFactory.sol";
import {IERC20} from "../src/Interfaces.sol";

contract DepotFactoryV4Test is Test {
    bytes32 constant ANN = 0xa96ff2a5665adeeaf864fc62ab5c974a09ccb154a2cd3385a2bb8b66898cdf86;
    bytes32 constant BOB = 0xe03cf22895377630978192fca8f046acf1901f461305d861be94d2f78eb47aad;
    address constant PAYER = 0xD771555b69D404A3bd119bDFb506E86151da7E00;
    bytes32 constant SALT = keccak256("landfall.depot-factory.v4");

    DepotFactoryV4 factory;
    MockUSDC usdc;
    MockMessenger messenger;

    function setUp() public {
        vm.chainId(84532);
        factory = new DepotFactoryV4();
        // Put the mocks where Circle's contracts live on Base Sepolia.
        vm.etch(address(factory.usdc()), address(new MockUSDC()).code);
        vm.etch(address(factory.messenger()), address(new MockMessenger()).code);
        usdc = MockUSDC(address(factory.usdc()));
        messenger = MockMessenger(address(factory.messenger()));
    }

    function test_hookBytesAreUnchanged() public view {
        // The same bytes DepotFactory, the TypeScript client and the Stellar contract use.
        assertEq(
            factory.hookData(4, PAYER),
            hex"4c414e4446414c4c01000000000000000400000006000000000000000000000000d771555b69d404a3bd119bdfb506e86151da7e00"
        );
        assertEq(factory.hookData(7, address(0)), hex"4c414e4446414c4c010000000000000007");
    }

    function test_eachBusinessIsPaidOnItsOwnContract() public {
        address a = factory.depotAddress(ANN, 1, PAYER);
        address b = factory.depotAddress(BOB, 1, PAYER);
        assertTrue(a != b);
        usdc.mint(a, 5e6);
        usdc.mint(b, 9e6);
        factory.flush(ANN, 1, PAYER, 0, 2000);
        (uint256 amt, uint32 dom, bytes32 rcpt, address tok, bytes32 caller,,,, address from) = messenger.last();
        assertEq(amt, 5e6);
        assertEq(dom, 27);
        assertEq(rcpt, ANN);
        assertEq(caller, ANN);
        assertEq(tok, address(usdc));
        assertEq(from, a);
        assertEq(messenger.lastHook(), factory.hookData(1, PAYER));
        assertEq(usdc.balanceOf(b), 9e6); // Bob's deposit is untouched
        factory.flush(BOB, 1, PAYER, 0, 2000);
        (,, rcpt,, caller,,,,) = messenger.last();
        assertEq(rcpt, BOB);
        assertEq(caller, BOB);
    }

    function test_flushTwice() public {
        address d = factory.depotAddress(ANN, 1, address(0));
        usdc.mint(d, 5e6);
        factory.flush(ANN, 1, address(0), 0, 2000);
        usdc.mint(d, 7e6);
        (address depot, uint256 amount) = factory.flush(ANN, 1, address(0), 0, 2000);
        assertEq(depot, d);
        assertEq(amount, 7e6);
    }

    function test_feeAndFinalityRules() public {
        usdc.mint(factory.depotAddress(ANN, 2, PAYER), 100e6); // cap 0.02 USDC
        vm.expectRevert(abi.encodeWithSelector(DepotFactoryV4.FeeTooHigh.selector, 20_001, 20_000));
        factory.flush(ANN, 2, PAYER, 20_001, 1000);
        vm.expectRevert(abi.encodeWithSelector(DepotFactoryV4.FeeTooHigh.selector, 1, 0));
        factory.flush(ANN, 2, PAYER, 1, 2000);
        vm.expectRevert(DepotFactoryV4.BadFinality.selector);
        factory.flush(ANN, 2, PAYER, 0, 1500);
        factory.flush(ANN, 2, PAYER, 20_000, 1000);
        vm.expectRevert(MerchantDepot.NothingToFlush.selector);
        factory.flush(ANN, 2, PAYER, 0, 2000);
    }

    function test_noLandfallContractRefuses() public {
        vm.expectRevert(DepotFactoryV4.BadLandfall.selector);
        factory.depotAddress(bytes32(0), 1, PAYER);
        vm.expectRevert(DepotFactoryV4.BadLandfall.selector);
        factory.flush(bytes32(0), 1, PAYER, 0, 2000);
    }

    function test_onlyFactoryCanFlushDepot() public {
        address d = factory.deploy(ANN, 6, PAYER);
        usdc.mint(d, 1e6);
        vm.expectRevert(MerchantDepot.OnlyFactory.selector);
        MerchantDepot(d).flush(0, 2000, "");
    }

    /// A payer who changes their mind needs nobody's help: deploy the depot, then take the money back.
    function test_payerCanRecoverBeforeAnyFlush() public {
        address d = factory.depotAddress(ANN, 8, PAYER);
        usdc.mint(d, 3e6);
        assertEq(factory.deploy(ANN, 8, PAYER), d);
        vm.prank(address(0xBEEF));
        vm.expectRevert(MerchantDepot.OnlyRefundTo.selector);
        MerchantDepot(d).withdraw(IERC20(address(usdc)), 3e6);
        vm.prank(PAYER);
        MerchantDepot(d).withdraw(IERC20(address(usdc)), 3e6);
        assertEq(usdc.balanceOf(PAYER), 3e6);
    }

    function test_noRefundAddressMeansNoWithdraw() public {
        address d = factory.deploy(ANN, 10, address(0));
        usdc.mint(d, 1e6);
        vm.prank(address(0));
        vm.expectRevert(MerchantDepot.OnlyRefundTo.selector);
        MerchantDepot(d).withdraw(IERC20(address(usdc)), 1e6);
    }

    function test_sameAddressesOnEveryChain() public {
        uint256[5] memory chains = [uint256(84532), 421614, 11155111, 8453, 42161];
        address firstFactory;
        address firstDepot;
        for (uint256 i; i < chains.length; i++) {
            uint256 snap = vm.snapshotState();
            vm.chainId(chains[i]);
            DepotFactoryV4 f = new DepotFactoryV4{salt: SALT}();
            if (i == 0) (firstFactory, firstDepot) = (address(f), f.depotAddress(ANN, 42, PAYER));
            assertEq(address(f), firstFactory, "factory address differs between chains");
            assertEq(f.depotAddress(ANN, 42, PAYER), firstDepot, "deposit address differs between chains");
            vm.revertToState(snap);
        }
        vm.chainId(1);
        vm.expectRevert(abi.encodeWithSelector(ChainConfig.UnsupportedChain.selector, 1));
        new DepotFactoryV4();
    }

    function testFuzz_flushMovesEverythingToTheRightBusiness(
        bytes32 landfall,
        uint64 id,
        address refundTo,
        uint96 amt,
        uint256 fee
    ) public {
        vm.assume(amt > 0 && landfall != bytes32(0));
        address d = factory.depotAddress(landfall, id, refundTo);
        usdc.mint(d, amt);
        fee = bound(fee, 0, (uint256(amt) * 200) / 1_000_000);
        (address depot, uint256 amount) = factory.flush(landfall, id, refundTo, fee, 1000);
        (,, bytes32 rcpt,, bytes32 caller,,,,) = messenger.last();
        assertEq(depot, d);
        assertEq(amount, amt);
        assertEq(rcpt, landfall);
        assertEq(caller, landfall);
        assertEq(usdc.balanceOf(d), 0);
    }

    function testFuzz_addressesDoNotCollide(bytes32 l1, uint64 i1, address r1, bytes32 l2, uint64 i2, address r2)
        public
        view
    {
        vm.assume(l1 != bytes32(0) && l2 != bytes32(0));
        vm.assume(l1 != l2 || i1 != i2 || r1 != r2);
        assertTrue(factory.depotAddress(l1, i1, r1) != factory.depotAddress(l2, i2, r2));
    }
}

/// Real Circle contracts: forge test --match-contract V4ForkTest --fork-url <rpc>
contract DepotFactoryV4ForkTest is Test {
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
        if (block.chainid == 31337) return;
        DepotFactoryV4 f = new DepotFactoryV4();
        bytes32 merchant = keccak256("some business");
        address d = f.depotAddress(merchant, 77, address(this));
        deal(address(f.usdc()), d, 3e6);
        vm.recordLogs();
        (, uint256 amount) = f.flush(merchant, 77, address(this), 0, 2000);
        assertEq(amount, 3e6);
        assertEq(f.usdc().balanceOf(d), 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool seen;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter == address(f.messenger()) && logs[i].topics[0] == DepositForBurn.selector) {
                (, bytes32 recipient, uint32 domain,,,, bytes memory hook) =
                    abi.decode(logs[i].data, (uint256, bytes32, uint32, bytes32, bytes32, uint256, bytes));
                assertEq(recipient, merchant);
                assertEq(domain, 27);
                assertEq(hook, f.hookData(77, address(this)));
                seen = true;
            }
        }
        assertTrue(seen, "DepositForBurn not emitted by Circle's messenger");
    }
}