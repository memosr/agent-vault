'use client'

import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'
import { Wallet, LogOut, AlertTriangle, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { arcTestnet } from '@/config/chain'
import { shortAddr } from '@/lib/utils'

export function ConnectButton() {
  const { address, isConnected, chain } = useAccount()
  const { connect, connectors, isPending } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain } = useSwitchChain()
  const [open, setOpen] = useState(false)

  if (!isConnected) {
    const connector = connectors[0]
    return (
      <button
        className="btn-primary flex items-center gap-2"
        onClick={() => connector && connect({ connector })}
        disabled={isPending}
      >
        <Wallet size={15} />
        {isPending ? 'Connecting…' : 'Connect Wallet'}
      </button>
    )
  }

  if (chain?.id !== arcTestnet.id) {
    return (
      <button
        className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm
          bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30
          transition-all duration-200"
        onClick={() => switchChain({ chainId: arcTestnet.id })}
      >
        <AlertTriangle size={14} />
        Switch to Arc Testnet
      </button>
    )
  }

  return (
    <div className="relative">
      <button
        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10
          hover:bg-white/10 transition-all text-sm font-medium"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse-slow" />
        {shortAddr(address!)}
        <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute right-0 top-11 z-50 glass-sm p-1 min-w-[160px] shadow-2xl"
          onMouseLeave={() => setOpen(false)}
        >
          <div className="px-3 py-2 text-xs text-white/40 border-b border-white/10 mb-1">
            {address?.slice(0, 10)}…{address?.slice(-6)}
          </div>
          <button
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-400
              hover:bg-red-500/10 transition-all"
            onClick={() => { disconnect(); setOpen(false) }}
          >
            <LogOut size={13} />
            Disconnect
          </button>
        </div>
      )}
    </div>
  )
}
