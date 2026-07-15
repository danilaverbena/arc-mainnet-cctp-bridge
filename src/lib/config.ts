"use client";

import { createConfig, http } from "wagmi";
import { mainnet, base, arbitrum, optimism, polygon, avalanche } from "wagmi/chains";
import { injected, walletConnect } from "wagmi/connectors";
import { arcMainnet } from "./chains";

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

export const config = createConfig({
  chains: [mainnet, base, arbitrum, optimism, polygon, avalanche, arcMainnet],
  connectors: [
    injected(),
    walletConnect({ projectId }),
  ],
  transports: {
    [mainnet.id]: http("https://eth.llamarpc.com"),
    [base.id]: http("https://mainnet.base.org"),
    [arbitrum.id]: http("https://arb1.arbitrum.io/rpc"),
    [optimism.id]: http("https://mainnet.optimism.io"),
    [polygon.id]: http("https://polygon-rpc.com"),
    [avalanche.id]: http("https://api.avax.network/ext/bc/C/rpc"),
    [arcMainnet.id]: http("https://rpc.arc.network"),
  },
});
