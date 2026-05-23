'use client'

import { useState } from 'react'
import { BarChart3, Shield, Bot } from 'lucide-react'
import { VaultStatus } from '@/components/tabs/VaultStatus'
import { OwnerControls } from '@/components/tabs/OwnerControls'
import { AgentConsole } from '@/components/tabs/AgentConsole'

const TABS = [
  { id: 'status', label: 'Vault Status', icon: BarChart3 },
  { id: 'owner', label: 'Owner Controls', icon: Shield },
  { id: 'agent', label: 'Agent Console', icon: Bot },
] as const

type TabId = (typeof TABS)[number]['id']

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>('status')

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="text-center space-y-2 pt-2">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-400 via-blue-400 to-cyan-400 bg-clip-text text-transparent">
          AgentVault
        </h1>
        <p className="text-white/40 text-sm">AI-controlled payment vault with spending limits &amp; whitelists</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md w-fit mx-auto">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 ${
              activeTab === id
                ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-white/40 hover:text-white/70 hover:bg-white/5'
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'status' && <VaultStatus />}
        {activeTab === 'owner' && <OwnerControls />}
        {activeTab === 'agent' && <AgentConsole />}
      </div>
    </div>
  )
}
