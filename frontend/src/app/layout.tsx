import type { Metadata } from 'next'
import './globals.css'
import { Providers } from '@/components/Providers'
import { Header } from '@/components/Header'

export const metadata: Metadata = {
  title: 'AgentVault',
  description: 'AI Agent Payment Vault on Arc Testnet',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>
          <Header />
          <main className="max-w-6xl mx-auto px-6 py-10">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
