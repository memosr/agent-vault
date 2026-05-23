'use client'

import { useAccount, useReadContract, usePublicClient, useWriteContract } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { parseAbiItem, parseUnits, isAddress } from 'viem'
import { useState } from 'react'
import {
  Shield,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bot,
  Settings,
  Plus,
  Minus,
  Lock,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react'
import { AGENT_VAULT_ADDRESS, USDC_ADDRESS, agentVaultAbi, usdcAbi } from '@/config/contracts'
import { formatUsdc, parseAddressList, shortAddr } from '@/lib/utils'

function TxStatus({ pending, success, error }: { pending: boolean; success: boolean; error?: string | null }) {
  if (pending) return <div className="flex items-center gap-2 text-yellow-400 text-sm mt-2"><Loader2 size={14} className="animate-spin" />Transaction pending…</div>
  if (success) return <div className="flex items-center gap-2 text-green-400 text-sm mt-2"><CheckCircle2 size={14} />Success!</div>
  if (error) return <div className="flex items-center gap-2 text-red-400 text-sm mt-2 break-all"><XCircle size={14} />{error}</div>
  return null
}

export function OwnerControls() {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const queryClient = useQueryClient()

  const { data: ownerAddr } = useReadContract({
    address: AGENT_VAULT_ADDRESS,
    abi: agentVaultAbi,
    functionName: 'owner',
    query: { refetchInterval: 30_000 },
  })

  const isOwner =
    address && ownerAddr
      ? address.toLowerCase() === (ownerAddr as string).toLowerCase()
      : false

  if (!address) {
    return (
      <div className="glass p-12 text-center">
        <Lock size={40} className="mx-auto mb-4 text-white/20" />
        <p className="text-white/50">Connect your wallet to access owner controls.</p>
      </div>
    )
  }

  if (!isOwner) {
    return (
      <div className="glass p-12 text-center">
        <Shield size={40} className="mx-auto mb-4 text-white/20" />
        <p className="text-white/50 mb-2">Connect as owner to access these controls.</p>
        <p className="text-white/30 text-sm font-mono">{ownerAddr ? shortAddr(ownerAddr as string) : '…'}</p>
      </div>
    )
  }

  return <OwnerPanel address={address} publicClient={publicClient} queryClient={queryClient} />
}

function OwnerPanel({ address, publicClient, queryClient }: {
  address: `0x${string}`
  publicClient: ReturnType<typeof usePublicClient>
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { writeContractAsync } = useWriteContract()

  const invalidate = () => {
    queryClient.invalidateQueries()
  }

  // ---- Read balances ----
  const { data: usdcBal } = useReadContract({
    address: USDC_ADDRESS,
    abi: usdcAbi,
    functionName: 'balanceOf',
    args: [address],
    query: { refetchInterval: 10_000 },
  })
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: USDC_ADDRESS,
    abi: usdcAbi,
    functionName: 'allowance',
    args: [address, AGENT_VAULT_ADDRESS],
    query: { refetchInterval: 10_000 },
  })

  // Whitelist from events
  const { data: whitelistAddrs, refetch: refetchWhitelist } = useQuery({
    queryKey: ['whitelistAddrs', publicClient?.chain?.id],
    queryFn: async () => {
      if (!publicClient) return []
      const [added, removed] = await Promise.all([
        publicClient.getLogs({
          address: AGENT_VAULT_ADDRESS,
          event: parseAbiItem('event WhitelistAdded(address indexed recipient)'),
          fromBlock: BigInt(0),
          toBlock: 'latest',
        }),
        publicClient.getLogs({
          address: AGENT_VAULT_ADDRESS,
          event: parseAbiItem('event WhitelistRemoved(address indexed recipient)'),
          fromBlock: BigInt(0),
          toBlock: 'latest',
        }),
      ])
      // Process in block order for correctness
      type Ev = { blockNumber: bigint | null; logIndex: number; type: 'add' | 'rm'; addr: string }
      const all: Ev[] = [
        ...added.map((l) => ({ blockNumber: l.blockNumber, logIndex: l.logIndex, type: 'add' as const, addr: l.args.recipient?.toLowerCase() ?? '' })),
        ...removed.map((l) => ({ blockNumber: l.blockNumber, logIndex: l.logIndex, type: 'rm' as const, addr: l.args.recipient?.toLowerCase() ?? '' })),
      ]
        .filter((e) => e.addr)
        .sort((a, b) => {
          if (a.blockNumber !== b.blockNumber) return Number((a.blockNumber ?? 0n) - (b.blockNumber ?? 0n))
          return a.logIndex - b.logIndex
        })
      const set = new Set<string>()
      for (const e of all) e.type === 'add' ? set.add(e.addr) : set.delete(e.addr)
      return [...set]
    },
    enabled: !!publicClient,
  })

  // ---- Deposit ----
  const [depositAmt, setDepositAmt] = useState('')
  const [depositStatus, setDepositStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  const handleDeposit = async () => {
    if (!depositAmt || !publicClient) return
    setDepositStatus({ pending: true, success: false, error: null })
    try {
      const amt = parseUnits(depositAmt, 18)
      const cur = (allowance as bigint | undefined) ?? 0n
      if (cur < amt) {
        const approveTx = await writeContractAsync({ address: USDC_ADDRESS, abi: usdcAbi, functionName: 'approve', args: [AGENT_VAULT_ADDRESS, amt] })
        await publicClient.waitForTransactionReceipt({ hash: approveTx })
        refetchAllowance()
      }
      const tx = await writeContractAsync({ address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'deposit', args: [amt] })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setDepositAmt('')
      setDepositStatus({ pending: false, success: true, error: null })
      invalidate()
    } catch (e) {
      setDepositStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  // ---- Withdraw ----
  const [withdrawAmt, setWithdrawAmt] = useState('')
  const [withdrawStatus, setWithdrawStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  const handleWithdraw = async () => {
    if (!withdrawAmt || !publicClient) return
    setWithdrawStatus({ pending: true, success: false, error: null })
    try {
      const amt = parseUnits(withdrawAmt, 18)
      const tx = await writeContractAsync({ address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'withdraw', args: [amt] })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setWithdrawAmt('')
      setWithdrawStatus({ pending: false, success: true, error: null })
      invalidate()
    } catch (e) {
      setWithdrawStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  // ---- Set Agent ----
  const [agentInput, setAgentInput] = useState('')
  const [agentStatus, setAgentStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  const handleSetAgent = async () => {
    if (!agentInput || !isAddress(agentInput) || !publicClient) return
    setAgentStatus({ pending: true, success: false, error: null })
    try {
      const tx = await writeContractAsync({ address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'setAgent', args: [agentInput as `0x${string}`] })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setAgentInput('')
      setAgentStatus({ pending: false, success: true, error: null })
      invalidate()
    } catch (e) {
      setAgentStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  // ---- Set Rules ----
  const [maxPay, setMaxPay] = useState('')
  const [dayLimit, setDayLimit] = useState('')
  const [rulesStatus, setRulesStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  const handleSetRules = async () => {
    if (!maxPay || !dayLimit || !publicClient) return
    setRulesStatus({ pending: true, success: false, error: null })
    try {
      const tx = await writeContractAsync({
        address: AGENT_VAULT_ADDRESS,
        abi: agentVaultAbi,
        functionName: 'setRules',
        args: [parseUnits(maxPay, 18), parseUnits(dayLimit, 18)],
      })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setMaxPay('')
      setDayLimit('')
      setRulesStatus({ pending: false, success: true, error: null })
      invalidate()
    } catch (e) {
      setRulesStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  // ---- Whitelist ----
  const [wlAddInput, setWlAddInput] = useState('')
  const [wlRmInput, setWlRmInput] = useState('')
  const [wlAddStatus, setWlAddStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })
  const [wlRmStatus, setWlRmStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  const handleWlAdd = async () => {
    const addrs = parseAddressList(wlAddInput)
    if (!addrs.length || !publicClient) return
    setWlAddStatus({ pending: true, success: false, error: null })
    try {
      const tx = await writeContractAsync({ address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'addToWhitelist', args: [addrs] })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setWlAddInput('')
      setWlAddStatus({ pending: false, success: true, error: null })
      refetchWhitelist()
      invalidate()
    } catch (e) {
      setWlAddStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  const handleWlRemove = async () => {
    const addrs = parseAddressList(wlRmInput)
    if (!addrs.length || !publicClient) return
    setWlRmStatus({ pending: true, success: false, error: null })
    try {
      const tx = await writeContractAsync({ address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'removeFromWhitelist', args: [addrs] })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setWlRmInput('')
      setWlRmStatus({ pending: false, success: true, error: null })
      refetchWhitelist()
      invalidate()
    } catch (e) {
      setWlRmStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 120) ?? 'Error' })
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Wallet USDC balance */}
      <div className="glass-sm px-4 py-3 flex items-center justify-between">
        <span className="text-white/40 text-sm">Your USDC Balance</span>
        <span className="text-white font-semibold">{formatUsdc(usdcBal as bigint | undefined)} USDC</span>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {/* Deposit */}
        <section className="glass p-5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <ArrowDownToLine size={16} className="text-green-400" />
            <h3 className="font-semibold text-white/80">Deposit USDC</h3>
          </div>
          <p className="text-xs text-white/30">Approves and transfers USDC into the vault.</p>
          <input
            className="input-field"
            type="number"
            placeholder="Amount (USDC)"
            value={depositAmt}
            onChange={(e) => setDepositAmt(e.target.value)}
          />
          <button
            className="btn-primary w-full"
            onClick={handleDeposit}
            disabled={!depositAmt || depositStatus.pending}
          >
            {depositStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Processing…</span> : 'Deposit'}
          </button>
          <TxStatus {...depositStatus} />
        </section>

        {/* Withdraw */}
        <section className="glass p-5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <ArrowUpFromLine size={16} className="text-rose-400" />
            <h3 className="font-semibold text-white/80">Withdraw USDC</h3>
          </div>
          <p className="text-xs text-white/30">Withdraw USDC from vault to your wallet.</p>
          <input
            className="input-field"
            type="number"
            placeholder="Amount (USDC)"
            value={withdrawAmt}
            onChange={(e) => setWithdrawAmt(e.target.value)}
          />
          <button
            className="btn-primary w-full"
            onClick={handleWithdraw}
            disabled={!withdrawAmt || withdrawStatus.pending}
          >
            {withdrawStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Processing…</span> : 'Withdraw'}
          </button>
          <TxStatus {...withdrawStatus} />
        </section>

        {/* Set Agent */}
        <section className="glass p-5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Bot size={16} className="text-blue-400" />
            <h3 className="font-semibold text-white/80">Set Agent</h3>
          </div>
          <p className="text-xs text-white/30">Assign a new agent address.</p>
          <input
            className="input-field font-mono"
            placeholder="0x…"
            value={agentInput}
            onChange={(e) => setAgentInput(e.target.value)}
          />
          <button
            className="btn-primary w-full"
            onClick={handleSetAgent}
            disabled={!agentInput || !isAddress(agentInput) || agentStatus.pending}
          >
            {agentStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Processing…</span> : 'Set Agent'}
          </button>
          <TxStatus {...agentStatus} />
        </section>

        {/* Update Rules */}
        <section className="glass p-5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Settings size={16} className="text-yellow-400" />
            <h3 className="font-semibold text-white/80">Update Rules</h3>
          </div>
          <p className="text-xs text-white/30">Set max single payment and daily limit.</p>
          <input
            className="input-field"
            type="number"
            placeholder="Max Single Payment (USDC)"
            value={maxPay}
            onChange={(e) => setMaxPay(e.target.value)}
          />
          <input
            className="input-field"
            type="number"
            placeholder="Daily Limit (USDC)"
            value={dayLimit}
            onChange={(e) => setDayLimit(e.target.value)}
          />
          <button
            className="btn-primary w-full"
            onClick={handleSetRules}
            disabled={!maxPay || !dayLimit || rulesStatus.pending}
          >
            {rulesStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Processing…</span> : 'Update Rules'}
          </button>
          <TxStatus {...rulesStatus} />
        </section>
      </div>

      {/* Whitelist */}
      <section className="glass p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield size={16} className="text-teal-400" />
          <h3 className="font-semibold text-white/80">Whitelist Management</h3>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Plus size={13} className="text-green-400" />
              <span className="text-xs font-medium text-white/60">Add Addresses</span>
            </div>
            <textarea
              className="input-field font-mono resize-none h-28"
              placeholder={'0x…\n0x…\n(one per line)'}
              value={wlAddInput}
              onChange={(e) => setWlAddInput(e.target.value)}
            />
            <button
              className="btn-primary w-full"
              onClick={handleWlAdd}
              disabled={!wlAddInput.trim() || wlAddStatus.pending}
            >
              {wlAddStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Adding…</span> : 'Add to Whitelist'}
            </button>
            <TxStatus {...wlAddStatus} />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Minus size={13} className="text-red-400" />
              <span className="text-xs font-medium text-white/60">Remove Addresses</span>
            </div>
            <textarea
              className="input-field font-mono resize-none h-28"
              placeholder={'0x…\n0x…\n(one per line)'}
              value={wlRmInput}
              onChange={(e) => setWlRmInput(e.target.value)}
            />
            <button
              className="btn-secondary w-full border-red-500/20 hover:bg-red-500/10 text-red-400"
              onClick={handleWlRemove}
              disabled={!wlRmInput.trim() || wlRmStatus.pending}
            >
              {wlRmStatus.pending ? <span className="flex items-center justify-center gap-2"><Loader2 size={14} className="animate-spin" />Removing…</span> : 'Remove from Whitelist'}
            </button>
            <TxStatus {...wlRmStatus} />
          </div>
        </div>

        {/* Current whitelist */}
        {whitelistAddrs && whitelistAddrs.length > 0 && (
          <div>
            <p className="section-label">Current Whitelist ({whitelistAddrs.length})</p>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {whitelistAddrs.map((addr) => (
                <div
                  key={addr}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-sm font-mono"
                >
                  <span className="text-white/70">{addr}</span>
                  <button
                    className="text-red-400/60 hover:text-red-400 transition-colors text-xs"
                    onClick={() => setWlRmInput((v) => (v ? v + '\n' + addr : addr))}
                  >
                    remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {whitelistAddrs?.length === 0 && (
          <p className="text-white/30 text-sm text-center py-4">No whitelisted addresses yet.</p>
        )}
      </section>
    </div>
  )
}
