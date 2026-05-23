'use client'

import type { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: ReactNode
  icon: ReactNode
  sub?: ReactNode
  accent?: string
}

export function StatCard({ label, value, icon, sub, accent = 'text-purple-400' }: StatCardProps) {
  return (
    <div className="glass p-5 flex flex-col gap-2 hover:bg-white/[0.07] transition-all duration-200">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-white/40">{label}</span>
        <span className={`${accent} opacity-70`}>{icon}</span>
      </div>
      <div className="text-2xl font-bold tracking-tight text-white">{value}</div>
      {sub && <div className="text-xs text-white/40">{sub}</div>}
    </div>
  )
}
