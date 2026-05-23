import { formatUnits } from 'viem'

export const EXPLORER = 'https://scan.testnet.arc.network'

export function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

export function explorerTx(hash: string): string {
  return `${EXPLORER}/tx/${hash}`
}

export function explorerAddr(addr: string): string {
  return `${EXPLORER}/address/${addr}`
}

export function formatUsdc(amount: bigint | undefined, decimals = 18): string {
  if (amount === undefined) return '—'
  const formatted = formatUnits(amount, decimals)
  const num = parseFloat(formatted)
  if (num === 0) return '0'
  if (num < 0.01) return '<0.01'
  return num.toLocaleString('en-US', { maximumFractionDigits: 4 })
}

export function timeAgo(timestampSec: bigint | number): string {
  const now = Math.floor(Date.now() / 1000)
  const sec = now - Number(timestampSec)
  if (sec < 60) return `${sec}s ago`
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`
  return `${Math.floor(sec / 86400)}d ago`
}

export function isValidAddress(addr: string): addr is `0x${string}` {
  return /^0x[0-9a-fA-F]{40}$/.test(addr)
}

export function parseAddressList(text: string): `0x${string}`[] {
  return text
    .split(/[\n,\s]+/)
    .map((s) => s.trim())
    .filter(isValidAddress)
}
