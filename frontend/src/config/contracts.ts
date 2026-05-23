export const AGENT_VAULT_ADDRESS = '0x9B07cC1E474f073997923950A2b4625988e9Fb79' as const
export const USDC_ADDRESS = '0x3600000000000000000000000000000000000000' as const

export const agentVaultAbi = [
  // ---- view ----
  {
    name: 'agent',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'owner',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'maxSinglePayment',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'dailyLimit',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'vaultBalance',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getCurrentDailySpent',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'whitelist',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'addr', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'canSpend',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [
      { name: 'ok', type: 'bool' },
      { name: 'reason', type: 'string' },
    ],
  },
  // ---- write ----
  {
    name: 'deposit',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'withdraw',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'setAgent',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'newAgent', type: 'address' }],
    outputs: [],
  },
  {
    name: 'setRules',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: '_maxSinglePayment', type: 'uint256' },
      { name: '_dailyLimit', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    name: 'addToWhitelist',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'recipients', type: 'address[]' }],
    outputs: [],
  },
  {
    name: 'removeFromWhitelist',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'recipients', type: 'address[]' }],
    outputs: [],
  },
  {
    name: 'spend',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [],
  },
  // ---- events ----
  {
    name: 'AgentChanged',
    type: 'event',
    inputs: [
      { name: 'oldAgent', type: 'address', indexed: true },
      { name: 'newAgent', type: 'address', indexed: true },
    ],
  },
  {
    name: 'RulesUpdated',
    type: 'event',
    inputs: [
      { name: 'maxSinglePayment', type: 'uint256', indexed: false },
      { name: 'dailyLimit', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'WhitelistAdded',
    type: 'event',
    inputs: [{ name: 'recipient', type: 'address', indexed: true }],
  },
  {
    name: 'WhitelistRemoved',
    type: 'event',
    inputs: [{ name: 'recipient', type: 'address', indexed: true }],
  },
  {
    name: 'AgentSpent',
    type: 'event',
    inputs: [
      { name: 'to', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'Deposited',
    type: 'event',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'Withdrawn',
    type: 'event',
    inputs: [
      { name: 'to', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
] as const

export const usdcAbi = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const
