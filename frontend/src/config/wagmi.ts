import { createConfig, http } from 'wagmi'
import { injected, metaMask } from 'wagmi/connectors'
import { arcTestnet } from './chain'

export const wagmiConfig = createConfig({
  chains: [arcTestnet],
  connectors: [
    metaMask(),
    injected({ target: 'metaMask' }),
  ],
  transports: {
    [arcTestnet.id]: http('https://rpc.testnet.arc.network'),
  },
})
