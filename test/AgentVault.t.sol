// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {AgentVault} from "../src/AgentVault.sol";

// ---------------------------------------------------------------------------
// Minimal ERC-20 mock — mint, transfer, transferFrom, approve, balanceOf
// ---------------------------------------------------------------------------
contract MockUSDC {
    string public name = "Mock USDC";
    string public symbol = "USDC";
    uint8 public decimals = 6;

    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;

    function mint(address to, uint256 amount) external {
        _balances[to] += amount;
    }

    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        _allowances[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(_balances[msg.sender] >= amount, "Insufficient balance");
        _balances[msg.sender] -= amount;
        _balances[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(_balances[from] >= amount, "Insufficient balance");
        require(_allowances[from][msg.sender] >= amount, "Insufficient allowance");
        _allowances[from][msg.sender] -= amount;
        _balances[from] -= amount;
        _balances[to] += amount;
        return true;
    }

    function allowance(address owner, address spender) external view returns (uint256) {
        return _allowances[owner][spender];
    }
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
contract AgentVaultTest is Test {
    AgentVault internal vault;
    MockUSDC internal usdc;

    address internal owner = makeAddr("owner");
    address internal agent = makeAddr("agent");
    address internal recipient = makeAddr("recipient");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant MAX_SINGLE = 500e6;   // 500 USDC
    uint256 internal constant DAILY_LIMIT = 2_000e6; // 2 000 USDC
    uint256 internal constant DEPOSIT_AMT = 5_000e6; // 5 000 USDC

    function setUp() public {
        usdc = new MockUSDC();
        vault = new AgentVault(address(usdc), owner);

        // Fund owner and approve vault for deposits
        usdc.mint(owner, DEPOSIT_AMT);
        vm.prank(owner);
        usdc.approve(address(vault), DEPOSIT_AMT);
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    function _depositAndConfigure() internal {
        vm.startPrank(owner);
        vault.deposit(DEPOSIT_AMT);
        vault.setAgent(agent);
        vault.setRules(MAX_SINGLE, DAILY_LIMIT);
        address[] memory r = new address[](1);
        r[0] = recipient;
        vault.addToWhitelist(r);
        vm.stopPrank();
    }

    // -----------------------------------------------------------------------
    // OWNER CONTROLS
    // -----------------------------------------------------------------------

    function test_Constructor_SetsOwnerAndUSDC() public view {
        assertEq(vault.owner(), owner);
        assertEq(address(vault.usdc()), address(usdc));
    }

    function test_SetAgent_OnlyOwner_Reverts() public {
        vm.prank(stranger);
        vm.expectRevert();
        vault.setAgent(agent);
    }

    function test_SetAgent_Success_EmitsEvent() public {
        vm.prank(owner);
        vm.expectEmit(true, true, false, false);
        emit AgentVault.AgentChanged(address(0), agent);
        vault.setAgent(agent);

        assertEq(vault.agent(), agent);
    }

    function test_SetAgent_UpdatesOldAgent() public {
        address agent2 = makeAddr("agent2");

        vm.prank(owner);
        vault.setAgent(agent);

        vm.prank(owner);
        vm.expectEmit(true, true, false, false);
        emit AgentVault.AgentChanged(agent, agent2);
        vault.setAgent(agent2);

        assertEq(vault.agent(), agent2);
    }

    function test_SetRules_OnlyOwner_Reverts() public {
        vm.prank(stranger);
        vm.expectRevert();
        vault.setRules(MAX_SINGLE, DAILY_LIMIT);
    }

    function test_SetRules_ZeroValues_Reverts() public {
        vm.prank(owner);
        vm.expectRevert("maxSinglePayment must be > 0");
        vault.setRules(0, DAILY_LIMIT);

        vm.prank(owner);
        vm.expectRevert("dailyLimit must be > 0");
        vault.setRules(MAX_SINGLE, 0);
    }

    function test_SetRules_Success_EmitsEvent() public {
        vm.prank(owner);
        vm.expectEmit(false, false, false, true);
        emit AgentVault.RulesUpdated(MAX_SINGLE, DAILY_LIMIT);
        vault.setRules(MAX_SINGLE, DAILY_LIMIT);

        assertEq(vault.maxSinglePayment(), MAX_SINGLE);
        assertEq(vault.dailyLimit(), DAILY_LIMIT);
    }

    // -----------------------------------------------------------------------
    // WHITELIST
    // -----------------------------------------------------------------------

    function test_AddToWhitelist_OnlyOwner_Reverts() public {
        address[] memory r = new address[](1);
        r[0] = recipient;

        vm.prank(stranger);
        vm.expectRevert();
        vault.addToWhitelist(r);
    }

    function test_AddToWhitelist_Batch_Success() public {
        address addr1 = makeAddr("addr1");
        address addr2 = makeAddr("addr2");
        address addr3 = makeAddr("addr3");

        address[] memory r = new address[](3);
        r[0] = addr1;
        r[1] = addr2;
        r[2] = addr3;

        vm.prank(owner);
        vm.expectEmit(true, false, false, false); emit AgentVault.WhitelistAdded(addr1);
        vm.expectEmit(true, false, false, false); emit AgentVault.WhitelistAdded(addr2);
        vm.expectEmit(true, false, false, false); emit AgentVault.WhitelistAdded(addr3);
        vault.addToWhitelist(r);

        assertTrue(vault.whitelist(addr1));
        assertTrue(vault.whitelist(addr2));
        assertTrue(vault.whitelist(addr3));
    }

    function test_RemoveFromWhitelist_Success() public {
        address[] memory r = new address[](1);
        r[0] = recipient;

        vm.startPrank(owner);
        vault.addToWhitelist(r);
        assertTrue(vault.whitelist(recipient));

        vm.expectEmit(true, false, false, false);
        emit AgentVault.WhitelistRemoved(recipient);
        vault.removeFromWhitelist(r);
        vm.stopPrank();

        assertFalse(vault.whitelist(recipient));
    }

    // -----------------------------------------------------------------------
    // DEPOSIT / WITHDRAW
    // -----------------------------------------------------------------------

    function test_Deposit_OnlyOwner_Reverts() public {
        usdc.mint(stranger, 100e6);
        vm.startPrank(stranger);
        usdc.approve(address(vault), 100e6);
        vm.expectRevert();
        vault.deposit(100e6);
        vm.stopPrank();
    }

    function test_Deposit_Success_IncreasesVaultBalance() public {
        uint256 amount = 1_000e6;

        vm.prank(owner);
        vm.expectEmit(true, false, false, true);
        emit AgentVault.Deposited(owner, amount);
        vault.deposit(amount);

        assertEq(vault.vaultBalance(), amount);
        assertEq(usdc.balanceOf(owner), DEPOSIT_AMT - amount);
    }

    function test_Deposit_ZeroAmount_Reverts() public {
        vm.prank(owner);
        vm.expectRevert("Amount must be > 0");
        vault.deposit(0);
    }

    function test_Withdraw_OnlyOwner_Reverts() public {
        vm.prank(owner);
        vault.deposit(DEPOSIT_AMT);

        vm.prank(stranger);
        vm.expectRevert();
        vault.withdraw(100e6);
    }

    function test_Withdraw_Success_DecreasesVaultBalance() public {
        vm.prank(owner);
        vault.deposit(DEPOSIT_AMT);

        uint256 withdrawAmt = 1_000e6;
        uint256 ownerBefore = usdc.balanceOf(owner);

        vm.prank(owner);
        vm.expectEmit(true, false, false, true);
        emit AgentVault.Withdrawn(owner, withdrawAmt);
        vault.withdraw(withdrawAmt);

        assertEq(vault.vaultBalance(), DEPOSIT_AMT - withdrawAmt);
        assertEq(usdc.balanceOf(owner), ownerBefore + withdrawAmt);
    }

    function test_Withdraw_ZeroAmount_Reverts() public {
        vm.prank(owner);
        vault.deposit(DEPOSIT_AMT);

        vm.prank(owner);
        vm.expectRevert("Amount must be > 0");
        vault.withdraw(0);
    }

    // -----------------------------------------------------------------------
    // AGENT SPENDING
    // -----------------------------------------------------------------------

    function test_Spend_NotAgent_Reverts() public {
        _depositAndConfigure();

        vm.prank(stranger);
        vm.expectRevert("Not agent");
        vault.spend(recipient, 100e6);
    }

    function test_Spend_NotWhitelisted_Reverts() public {
        _depositAndConfigure();

        vm.prank(agent);
        vm.expectRevert("Recipient not whitelisted");
        vault.spend(stranger, 100e6);
    }

    function test_Spend_ExceedsSinglePaymentLimit_Reverts() public {
        _depositAndConfigure();

        vm.prank(agent);
        vm.expectRevert("Exceeds single payment limit");
        vault.spend(recipient, MAX_SINGLE + 1);
    }

    function test_Spend_ExceedsDailyLimit_Reverts() public {
        _depositAndConfigure();

        // Spend up to the daily limit across multiple calls
        uint256 spendPerTx = MAX_SINGLE; // 500 USDC
        uint256 calls = DAILY_LIMIT / spendPerTx; // 4 calls = 2000 USDC

        vm.startPrank(agent);
        for (uint256 i = 0; i < calls; i++) {
            vault.spend(recipient, spendPerTx);
        }

        vm.expectRevert("Exceeds daily limit");
        vault.spend(recipient, 1);
        vm.stopPrank();
    }

    function test_Spend_Success_DecreasesVaultBalance() public {
        _depositAndConfigure();

        uint256 amount = 200e6;
        uint256 vaultBefore = vault.vaultBalance();
        uint256 recipientBefore = usdc.balanceOf(recipient);

        vm.prank(agent);
        vault.spend(recipient, amount);

        assertEq(vault.vaultBalance(), vaultBefore - amount);
        assertEq(usdc.balanceOf(recipient), recipientBefore + amount);
    }

    function test_Spend_MultipleInOneDay_AccumulatesDailySpent() public {
        _depositAndConfigure();

        vm.startPrank(agent);
        vault.spend(recipient, 100e6);
        vault.spend(recipient, 200e6);
        vault.spend(recipient, 150e6);
        vm.stopPrank();

        assertEq(vault.getCurrentDailySpent(), 450e6);
    }

    function test_Spend_NextDay_ResetsDailySpent() public {
        _depositAndConfigure();

        vm.prank(agent);
        vault.spend(recipient, MAX_SINGLE); // 500 USDC — at the per-tx cap

        assertEq(vault.getCurrentDailySpent(), MAX_SINGLE);

        // Warp forward 24 hours + 1 second into the next day
        vm.warp(block.timestamp + 1 days + 1);

        // dailySpent view should now read 0
        assertEq(vault.getCurrentDailySpent(), 0);

        // Agent can spend again up to the full daily limit
        vm.prank(agent);
        vault.spend(recipient, MAX_SINGLE);

        assertEq(vault.getCurrentDailySpent(), MAX_SINGLE);
        assertEq(vault.dailySpent(), MAX_SINGLE); // storage updated
    }

    function test_Spend_EmitsEvent() public {
        _depositAndConfigure();

        uint256 amount = 300e6;

        vm.prank(agent);
        vm.expectEmit(true, false, false, true);
        emit AgentVault.AgentSpent(recipient, amount);
        vault.spend(recipient, amount);
    }

    // -----------------------------------------------------------------------
    // VIEW FUNCTIONS
    // -----------------------------------------------------------------------

    function test_VaultBalance_ReturnsCorrect() public {
        assertEq(vault.vaultBalance(), 0);

        vm.prank(owner);
        vault.deposit(DEPOSIT_AMT);

        assertEq(vault.vaultBalance(), DEPOSIT_AMT);
    }

    function test_GetCurrentDailySpent_NewDay_ReturnsZero() public {
        _depositAndConfigure();

        vm.prank(agent);
        vault.spend(recipient, 100e6);

        assertEq(vault.getCurrentDailySpent(), 100e6);

        vm.warp(block.timestamp + 1 days + 1);

        assertEq(vault.getCurrentDailySpent(), 0);
        // Raw storage still holds old value — view normalises it
        assertEq(vault.dailySpent(), 100e6);
    }

    function test_CanSpend_ReturnsCorrectReasons() public {
        _depositAndConfigure();

        // Happy path — called by agent
        vm.prank(agent);
        (bool ok, string memory reason) = vault.canSpend(recipient, 100e6);
        assertTrue(ok);
        assertEq(reason, "");

        // Not agent
        vm.prank(stranger);
        (ok, reason) = vault.canSpend(recipient, 100e6);
        assertFalse(ok);
        assertEq(reason, "Not agent");

        // Recipient not whitelisted
        vm.prank(agent);
        (ok, reason) = vault.canSpend(stranger, 100e6);
        assertFalse(ok);
        assertEq(reason, "Recipient not whitelisted");

        // Exceeds single payment limit
        vm.prank(agent);
        (ok, reason) = vault.canSpend(recipient, MAX_SINGLE + 1);
        assertFalse(ok);
        assertEq(reason, "Exceeds single payment limit");

        // Exceeds daily limit — burn through the limit first
        vm.startPrank(agent);
        vault.spend(recipient, MAX_SINGLE); // 500
        vault.spend(recipient, MAX_SINGLE); // 1000
        vault.spend(recipient, MAX_SINGLE); // 1500
        vault.spend(recipient, MAX_SINGLE); // 2000  — at cap
        (ok, reason) = vault.canSpend(recipient, 1);
        vm.stopPrank();
        assertFalse(ok);
        assertEq(reason, "Exceeds daily limit");
    }

    // -----------------------------------------------------------------------
    // INTEGRATION
    // -----------------------------------------------------------------------

    function test_FullFlow_DepositSetRulesWhitelistAgentSpend() public {
        // 1. Owner deposits
        vm.prank(owner);
        vault.deposit(DEPOSIT_AMT);
        assertEq(vault.vaultBalance(), DEPOSIT_AMT);

        // 2. Owner sets rules
        vm.prank(owner);
        vault.setRules(MAX_SINGLE, DAILY_LIMIT);

        // 3. Owner assigns agent
        vm.prank(owner);
        vault.setAgent(agent);

        // 4. Owner whitelists two recipients
        address recip2 = makeAddr("recip2");
        address[] memory r = new address[](2);
        r[0] = recipient;
        r[1] = recip2;
        vm.prank(owner);
        vault.addToWhitelist(r);

        // 5. Agent spends to both recipients across two days
        vm.prank(agent);
        vault.spend(recipient, 400e6);

        vm.prank(agent);
        vault.spend(recip2, 300e6);

        assertEq(vault.getCurrentDailySpent(), 700e6);
        assertEq(vault.vaultBalance(), DEPOSIT_AMT - 700e6);

        // 6. New day — daily counter resets
        vm.warp(block.timestamp + 1 days + 1);

        vm.prank(agent);
        vault.spend(recipient, MAX_SINGLE);

        assertEq(vault.getCurrentDailySpent(), MAX_SINGLE);
        assertEq(vault.vaultBalance(), DEPOSIT_AMT - 700e6 - MAX_SINGLE);

        // 7. Owner removes recip2 from whitelist and removes agent
        address[] memory r2 = new address[](1);
        r2[0] = recip2;
        vm.prank(owner);
        vault.removeFromWhitelist(r2);
        assertFalse(vault.whitelist(recip2));

        vm.prank(owner);
        vault.setAgent(address(0));
        assertEq(vault.agent(), address(0));

        // 8. Old agent can no longer spend
        vm.prank(agent);
        vm.expectRevert("Not agent");
        vault.spend(recipient, 100e6);

        // 9. Owner withdraws remaining balance
        uint256 remaining = vault.vaultBalance();
        vm.prank(owner);
        vault.withdraw(remaining);
        assertEq(vault.vaultBalance(), 0);
    }
}
