'use client'

import { useReadContracts, usePublicClient } from 'wagmi'
import { useQuery } from '@tanstack/react-query'
import { parseAbiItem } from 'viem'
import {
  Wallet,
  Bot,
  CreditCard,
  BarChart3,
  TrendingUp,
  Users,
  ExternalLink,
  Activity,
} from 'lucide-react'
import { StatCard } from '@/components/StatCard'
import { AGENT_VAULT_ADDRESS, agentVaultAbi } from '@/config/contracts'
import { formatUsdc, shortAddr, explorerAddr, explorerTx, timeAgo } from '@/lib/utils'

const vaultReads = [
  { address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'vaultBalance' },
  { address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'agent' },
  { address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'maxSinglePayment' },
  { address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'dailyLimit' },
  { address: AGENT_VAULT_ADDRESS, abi: agentVaultAbi, functionName: 'getCurrentDailySpent' },
] as const

export function VaultStatus() {
  const publicClient = usePublicClient()

  const { data, isLoading } = useReadContracts({
    contracts: vaultReads,
    query: { refetchInterval: 15_000 },
  })

  const [vaultBal, agent, maxPay, dailyLim, dailySpent] = data ?? []

  // Whitelist count from events
  const { data: whitelistCount } = useQuery({
    queryKey: ['whitelistCount', publicClient?.chain?.id],
    queryFn: async () => {
      if (!publicClient) return 0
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
      const set = new Set<string>()
      for (const l of added) if (l.args.recipient) set.add(l.args.recipient.toLowerCase())
      for (const l of removed) if (l.args.recipient) set.delete(l.args.recipient.toLowerCase())
      return set.size
    },
    enabled: !!publicClient,
    refetchInterval: 30_000,
  })

  // AgentSpent event feed
  const { data: activities } = useQuery({
    queryKey: ['agentSpentEvents', publicClient?.chain?.id],
    queryFn: async () => {
      if (!publicClient) return []
      const logs = await publicClient.getLogs({
        address: AGENT_VAULT_ADDRESS,
        event: parseAbiItem('event AgentSpent(address indexed to, uint256 amount)'),
        fromBlock: BigInt(0),
        toBlock: 'latest',
      })
      const last20 = logs.slice(-20).reverse()
      // batch-fetch unique block timestamps
      const blockNums = [...new Set(last20.map((l) => l.blockNumber).filter(Boolean))] as bigint[]
      const blocks = await Promise.allSettled(
        blockNums.map((bn) => publicClient.getBlock({ blockNumber: bn }))
      )
      const tsMap = new Map<bigint, bigint>()
      blocks.forEach((res, i) => {
        if (res.status === 'fulfilled') tsMap.set(blockNums[i], res.value.timestamp)
      })
      return last20.map((l) => ({
        to: l.args.to!,
        amount: l.args.amount!,
        blockNumber: l.blockNumber!,
        txHash: l.transactionHash!,
        timestamp: l.blockNumber ? tsMap.get(l.blockNumber) : undefined,
      }))
    },
    enabled: !!publicClient,
    refetchInterval: 15_000,
  })

  const agentAddr = agent?.result as `0x${string}` | undefined
  const vaultBalance = vaultBal?.result as bigint | undefined
  const maxSinglePay = maxPay?.result as bigint | undefined
  const limit = dailyLim?.result as bigint | undefined
  const spent = dailySpent?.result as bigint | undefined

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Stat grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard
          label="Vault Balance"
          value={
            isLoading ? (
              <span className="text-white/30">Loading…</span>
            ) : (
              <>{formatUsdc(vaultBalance)} <span className="text-base text-white/50">USDC</span></>
            )
          }
          icon={<Wallet size={18} />}
          accent="text-purple-400"
        />
        <StatCard
          label="Current Agent"
          value={
            agentAddr && agentAddr !== '0x0000000000000000000000000000000000000000' ? (
              <a
                href={explorerAddr(agentAddr)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors text-lg"
              >
                {shortAddr(agentAddr)}
                <ExternalLink size={13} />
              </a>
            ) : (
              <span className="text-white/30 text-lg">None</span>
            )
          }
          icon={<Bot size={18} />}
          accent="text-blue-400"
        />
        <StatCard
          label="Max Single Payment"
          value={
            <>
              {formatUsdc(maxSinglePay)} <span className="text-base text-white/50">USDC</span>
            </>
          }
          icon={<CreditCard size={18} />}
          accent="text-green-400"
        />
        <StatCard
          label="Daily Limit"
          value={
            <>
              {formatUsdc(limit)} <span className="text-base text-white/50">USDC</span>
            </>
          }
          icon={<BarChart3 size={18} />}
          accent="text-yellow-400"
        />
        <StatCard
          label="Today's Spending"
          value={
            <>
              {formatUsdc(spent)} <span className="text-base text-white/50">USDC</span>
            </>
          }
          sub={limit && spent ? `${limit > 0n ? Math.round((Number(spent) * 100) / Number(limit)) : 0}% of daily limit` : undefined}
          icon={<TrendingUp size={18} />}
          accent="text-rose-400"
        />
        <StatCard
          label="Whitelisted"
          value={
            whitelistCount !== undefined ? (
              <>{whitelistCount} <span className="text-base text-white/50">addresses</span></>
            ) : (
              <span className="text-white/30">…</span>
            )
          }
          icon={<Users size={18} />}
          accent="text-teal-400"
        />
      </div>

      {/* Activity feed */}
      <div className="glass p-6">
        <div className="flex items-center gap-2 mb-5">
          <Activity size={16} className="text-purple-400" />
          <h2 className="font-semibold text-white/80">Recent Agent Spends</h2>
        </div>

        {!activities ? (
          <div className="text-white/30 text-sm text-center py-8">Loading activity…</div>
        ) : activities.length === 0 ? (
          <div className="text-white/30 text-sm text-center py-8">No spend activity yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-white/30 text-xs uppercase tracking-widest border-b border-white/5">
                  <th className="text-left pb-3 font-medium">Recipient</th>
                  <th className="text-right pb-3 font-medium">Amount</th>
                  <th className="text-right pb-3 font-medium">When</th>
                  <th className="text-right pb-3 font-medium">Tx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activities.map((ev, i) => (
                  <tr key={i} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 pr-4">
                      <a
                        href={explorerAddr(ev.to)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-400 hover:text-blue-300 transition-colors font-mono"
                      >
                        {shortAddr(ev.to)}
                      </a>
                    </td>
                    <td className="py-3 text-right text-green-400 font-semibold">
                      {formatUsdc(ev.amount)} USDC
                    </td>
                    <td className="py-3 text-right text-white/40">
                      {ev.timestamp ? timeAgo(ev.timestamp) : `Block ${ev.blockNumber}`}
                    </td>
                    <td className="py-3 text-right">
                      <a
                        href={explorerTx(ev.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-white/30 hover:text-white/60 transition-colors"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
