'use client'

import { Shield } from 'lucide-react'
import { ConnectButton } from './ConnectButton'

export function Header() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/5 bg-black/20 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Shield size={16} className="text-white" />
          </div>
          <div>
            <span className="font-bold text-white text-lg leading-none">AgentVault</span>
            <div className="text-[10px] text-white/30 uppercase tracking-widest">Arc Testnet</div>
          </div>
        </div>
        <ConnectButton />
      </div>
    </header>
  )
}
