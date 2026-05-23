'use client'

import { useAccount, useReadContract, usePublicClient, useWriteContract } from 'wagmi'
import { useQuery } from '@tanstack/react-query'
import { parseAbiItem, parseUnits, isAddress } from 'viem'
import { useState, useEffect } from 'react'
import {
  Bot,
  Send,
  Lock,
  CheckCircle2,
  XCircle,
  Loader2,
  Wallet,
  TrendingUp,
  AlertCircle,
} from 'lucide-react'
import { AGENT_VAULT_ADDRESS, agentVaultAbi } from '@/config/contracts'
import { formatUsdc, shortAddr, parseAddressList } from '@/lib/utils'

export function AgentConsole() {
  const { address } = useAccount()
  const publicClient = usePublicClient()

  const { data: agentAddr } = useReadContract({
    address: AGENT_VAULT_ADDRESS,
    abi: agentVaultAbi,
    functionName: 'agent',
    query: { refetchInterval: 15_000 },
  })

  const isAgent =
    address && agentAddr
      ? address.toLowerCase() === (agentAddr as string).toLowerCase()
      : false

  if (!address) {
    return (
      <div className="glass p-12 text-center">
        <Lock size={40} className="mx-auto mb-4 text-white/20" />
        <p className="text-white/50">Connect your wallet to access the agent console.</p>
      </div>
    )
  }

  if (!isAgent) {
    return (
      <div className="glass p-12 text-center">
        <Bot size={40} className="mx-auto mb-4 text-white/20" />
        <p className="text-white/50 mb-2">This wallet is not the assigned agent.</p>
        <p className="text-white/30 text-sm">
          Assigned agent:{' '}
          {agentAddr && (agentAddr as string) !== '0x0000000000000000000000000000000000000000'
            ? <span className="font-mono">{shortAddr(agentAddr as string)}</span>
            : 'none'}
        </p>
      </div>
    )
  }

  return <AgentPanel address={address} publicClient={publicClient} />
}

function AgentPanel({ address, publicClient }: {
  address: `0x${string}`
  publicClient: ReturnType<typeof usePublicClient>
}) {
  const { writeContractAsync } = useWriteContract()

  const { data: vaultBalance, refetch: refetchBal } = useReadContract({
    address: AGENT_VAULT_ADDRESS,
    abi: agentVaultAbi,
    functionName: 'vaultBalance',
    query: { refetchInterval: 10_000 },
  })

  const { data: dailyLimit } = useReadContract({
    address: AGENT_VAULT_ADDRESS,
    abi: agentVaultAbi,
    functionName: 'dailyLimit',
    query: { refetchInterval: 30_000 },
  })

  const { data: dailySpent, refetch: refetchSpent } = useReadContract({
    address: AGENT_VAULT_ADDRESS,
    abi: agentVaultAbi,
    functionName: 'getCurrentDailySpent',
    query: { refetchInterval: 10_000 },
  })

  // Whitelist for recipient dropdown
  const { data: whitelistAddrs } = useQuery({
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
    refetchInterval: 30_000,
  })

  // ---- Spend form ----
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('')
  const [status, setStatus] = useState<{ pending: boolean; success: boolean; error: string | null }>({ pending: false, success: false, error: null })

  // canSpend validation — simulate as the agent
  const { data: canSpendResult, isLoading: canSpendLoading } = useQuery({
    queryKey: ['canSpend', recipient, amount, address, publicClient?.chain?.id],
    queryFn: async () => {
      if (!publicClient || !address || !isAddress(recipient) || !amount) return null
      try {
        const result = await publicClient.readContract({
          address: AGENT_VAULT_ADDRESS,
          abi: agentVaultAbi,
          functionName: 'canSpend',
          args: [recipient as `0x${string}`, parseUnits(amount, 18)],
          account: address,
        })
        return result as readonly [boolean, string]
      } catch {
        return null
      }
    },
    enabled: !!recipient && isAddress(recipient) && !!amount && parseFloat(amount) > 0,
    refetchInterval: false,
  })

  const canSpendOk = canSpendResult?.[0] ?? false
  const canSpendReason = canSpendResult?.[1] ?? ''

  const dailyLimitN = dailyLimit as bigint | undefined
  const dailySpentN = dailySpent as bigint | undefined
  const spentPercent =
    dailyLimitN && dailySpentN && dailyLimitN > 0n
      ? Math.min(100, Math.round((Number(dailySpentN) * 100) / Number(dailyLimitN)))
      : 0

  const handleSpend = async () => {
    if (!isAddress(recipient) || !amount || !publicClient) return
    setStatus({ pending: true, success: false, error: null })
    try {
      const tx = await writeContractAsync({
        address: AGENT_VAULT_ADDRESS,
        abi: agentVaultAbi,
        functionName: 'spend',
        args: [recipient as `0x${string}`, parseUnits(amount, 18)],
      })
      await publicClient.waitForTransactionReceipt({ hash: tx })
      setRecipient('')
      setAmount('')
      setStatus({ pending: false, success: true, error: null })
      refetchBal()
      refetchSpent()
    } catch (e) {
      setStatus({ pending: false, success: false, error: (e as Error).message?.slice(0, 200) ?? 'Error' })
    }
  }

  const showValidation = !!recipient && isAddress(recipient) && !!amount && parseFloat(amount) > 0

  return (
    <div className="space-y-6 animate-fade-in max-w-xl mx-auto">
      {/* Agent badge */}
      <div className="glass-sm px-4 py-3 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
          <Bot size={16} className="text-blue-400" />
        </div>
        <div>
          <div className="text-xs text-white/40">Connected as Agent</div>
          <div className="text-sm font-mono text-white/70">{shortAddr(address)}</div>
        </div>
      </div>

      {/* Balance + daily spending stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="glass p-4 space-y-1">
          <div className="flex items-center gap-2 text-white/40 text-xs uppercase tracking-widest">
            <Wallet size={12} /> Vault Balance
          </div>
          <div className="text-xl font-bold">{formatUsdc(vaultBalance as bigint | undefined)} <span className="text-sm text-white/40">USDC</span></div>
        </div>
        <div className="glass p-4 space-y-1">
          <div className="flex items-center gap-2 text-white/40 text-xs uppercase tracking-widest">
            <TrendingUp size={12} /> Daily Spent
          </div>
          <div className="text-xl font-bold">{formatUsdc(dailySpentN)} <span className="text-sm text-white/40">USDC</span></div>
          <div className="text-xs text-white/30">of {formatUsdc(dailyLimitN)} limit</div>
        </div>
      </div>

      {/* Daily budget bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs text-white/40">
          <span>Daily Budget Used</span>
          <span>{spentPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              spentPercent > 90 ? 'bg-red-500' : spentPercent > 70 ? 'bg-yellow-500' : 'bg-purple-500'
            }`}
            style={{ width: `${spentPercent}%` }}
          />
        </div>
      </div>

      {/* Spend form */}
      <div className="glass p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Send size={16} className="text-purple-400" />
          <h3 className="font-semibold text-white/80">Send USDC</h3>
        </div>

        {/* Recipient */}
        <div className="space-y-2">
          <label className="text-xs text-white/40">Recipient</label>
          {whitelistAddrs && whitelistAddrs.length > 0 ? (
            <div className="space-y-2">
              <select
                className="input-field"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              >
                <option value="">— Select whitelisted address —</option>
                {whitelistAddrs.map((addr) => (
                  <option key={addr} value={addr}>{addr}</option>
                ))}
                <option value="__custom">Enter custom address…</option>
              </select>
              {recipient === '__custom' && (
                <input
                  className="input-field font-mono"
                  placeholder="0x…"
                  value={''}
                  onChange={(e) => setRecipient(e.target.value)}
                />
              )}
            </div>
          ) : (
            <input
              className="input-field font-mono"
              placeholder="0x…"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
          )}
        </div>

        {/* Amount */}
        <div className="space-y-2">
          <label className="text-xs text-white/40">Amount (USDC)</label>
          <input
            className="input-field"
            type="number"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>

        {/* canSpend validation */}
        {showValidation && (
          <div
            className={`flex items-start gap-2 px-3 py-2 rounded-lg text-sm ${
              canSpendLoading
                ? 'bg-white/5 text-white/40'
                : canSpendOk
                ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}
          >
            {canSpendLoading ? (
              <><Loader2 size={14} className="animate-spin mt-0.5" />Validating…</>
            ) : canSpendOk ? (
              <><CheckCircle2 size={14} className="mt-0.5" />Ready to send</>
            ) : (
              <><AlertCircle size={14} className="mt-0.5 shrink-0" />{canSpendReason || 'Cannot spend'}</>
            )}
          </div>
        )}

        {/* Spend button */}
        <button
          className="btn-primary w-full py-3 text-base"
          onClick={handleSpend}
          disabled={
            !recipient ||
            recipient === '__custom' ||
            !isAddress(recipient) ||
            !amount ||
            parseFloat(amount) <= 0 ||
            (showValidation && !canSpendOk) ||
            status.pending
          }
        >
          {status.pending ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" />
              Sending…
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Send size={15} />
              Send {amount ? `${amount} USDC` : 'USDC'}
            </span>
          )}
        </button>

        {status.success && (
          <div className="flex items-center gap-2 text-green-400 text-sm">
            <CheckCircle2 size={14} />
            Sent successfully!
          </div>
        )}
        {status.error && (
          <div className="flex items-start gap-2 text-red-400 text-sm break-all">
            <XCircle size={14} className="mt-0.5 shrink-0" />
            {status.error}
          </div>
        )}
      </div>
    </div>
  )
}
