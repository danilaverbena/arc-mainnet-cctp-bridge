import { defineChain } from "viem";

export const arcMainnet = defineChain({
  id: 5042002,
  name: "Arc",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://rpc.arc.network"],
    },
  },
  blockExplorers: {
    default: { name: "ArcScan", url: "https://arcscan.app" },
  },
});

export const SUPPORTED_CHAINS = [
  { id: 1, name: "Ethereum", icon: "Ξ", color: "#627EEA" },
  { id: 8453, name: "Base", icon: "B", color: "#0052FF" },
  { id: 42161, name: "Arbitrum", icon: "A", color: "#28A0F0" },
  { id: 10, name: "Optimism", icon: "O", color: "#FF0420" },
  { id: 137, name: "Polygon", icon: "P", color: "#8247E5" },
  { id: 43114, name: "Avalanche", icon: "AV", color: "#E84142" },
] as const;

export const CCTP_DOMAIN_MAP: Record<number, number> = {
  1: 0,       // Ethereum
  8453: 6,    // Base
  42161: 3,   // Arbitrum
  10: 2,      // Optimism
  137: 7,     // Polygon
  43114: 1,   // Avalanche
};

export const CHAIN_ICONS: Record<number, string> = {
  1: "Ξ",
  8453: "B",
  42161: "A",
  10: "O",
  137: "P",
  43114: "AV",
};

export const CHAIN_COLORS: Record<number, string> = {
  1: "#627EEA",
  8453: "#0052FF",
  42161: "#28A0F0",
  10: "#FF0420",
  137: "#8247E5",
  43114: "#E84142",
};
