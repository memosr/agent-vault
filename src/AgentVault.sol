// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
}

contract AgentVault is Ownable, ReentrancyGuard {
    IERC20 public immutable usdc;

    address public agent;
    uint256 public maxSinglePayment;
    uint256 public dailyLimit;
    uint256 public dailySpent;
    uint256 public lastResetDay;

    mapping(address => bool) public whitelist;

    event AgentChanged(address indexed oldAgent, address indexed newAgent);
    event RulesUpdated(uint256 maxSinglePayment, uint256 dailyLimit);
    event WhitelistAdded(address indexed recipient);
    event WhitelistRemoved(address indexed recipient);
    event AgentSpent(address indexed to, uint256 amount);
    event Deposited(address indexed from, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    constructor(address _usdc, address initialOwner) Ownable(initialOwner) {
        require(_usdc != address(0), "Invalid USDC address");
        usdc = IERC20(_usdc);
    }

    // -------------------------------------------------------------------------
    // Owner functions
    // -------------------------------------------------------------------------

    function setAgent(address newAgent) external onlyOwner {
        address old = agent;
        agent = newAgent;
        emit AgentChanged(old, newAgent);
    }

    function setRules(uint256 _maxSinglePayment, uint256 _dailyLimit) external onlyOwner {
        require(_maxSinglePayment > 0, "maxSinglePayment must be > 0");
        require(_dailyLimit > 0, "dailyLimit must be > 0");
        maxSinglePayment = _maxSinglePayment;
        dailyLimit = _dailyLimit;
        emit RulesUpdated(_maxSinglePayment, _dailyLimit);
    }

    function addToWhitelist(address[] calldata recipients) external onlyOwner {
        for (uint256 i = 0; i < recipients.length; i++) {
            whitelist[recipients[i]] = true;
            emit WhitelistAdded(recipients[i]);
        }
    }

    function removeFromWhitelist(address[] calldata recipients) external onlyOwner {
        for (uint256 i = 0; i < recipients.length; i++) {
            whitelist[recipients[i]] = false;
            emit WhitelistRemoved(recipients[i]);
        }
    }

    /// @dev Owner must approve this contract on the USDC token before calling.
    function deposit(uint256 amount) external onlyOwner {
        require(amount > 0, "Amount must be > 0");
        require(usdc.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        emit Deposited(msg.sender, amount);
    }

    function withdraw(uint256 amount) external onlyOwner {
        require(amount > 0, "Amount must be > 0");
        require(usdc.transfer(msg.sender, amount), "Transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    // -------------------------------------------------------------------------
    // Agent function
    // -------------------------------------------------------------------------

    function spend(address to, uint256 amount) external nonReentrant {
        require(msg.sender == agent, "Not agent");
        require(whitelist[to], "Recipient not whitelisted");
        require(amount <= maxSinglePayment, "Exceeds single payment limit");

        uint256 today = block.timestamp / 1 days;
        if (today != lastResetDay) {
            dailySpent = 0;
            lastResetDay = today;
        }

        require(dailySpent + amount <= dailyLimit, "Exceeds daily limit");

        dailySpent += amount;
        require(usdc.transfer(to, amount), "Transfer failed");
        emit AgentSpent(to, amount);
    }

    // -------------------------------------------------------------------------
    // View functions
    // -------------------------------------------------------------------------

    function vaultBalance() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    function getCurrentDailySpent() external view returns (uint256) {
        if (block.timestamp / 1 days != lastResetDay) return 0;
        return dailySpent;
    }

    function canSpend(address to, uint256 amount) external view returns (bool ok, string memory reason) {
        if (msg.sender != agent) return (false, "Not agent");
        if (!whitelist[to]) return (false, "Recipient not whitelisted");
        if (amount > maxSinglePayment) return (false, "Exceeds single payment limit");

        uint256 effectiveSpent = (block.timestamp / 1 days != lastResetDay) ? 0 : dailySpent;
        if (effectiveSpent + amount > dailyLimit) return (false, "Exceeds daily limit");

        return (true, "");
    }
}
