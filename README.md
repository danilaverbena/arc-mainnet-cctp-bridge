# Arc Mainnet CCTP Bridge

Bridge USDC to **Arc Mainnet** via Circle CCTP v2.

## How it works

1. **Approve** USDC spend by CCTP TokenMessenger on source chain
2. **Burn** USDC via `depositForBurn` (CCTP v2)
3. **Attestation** Circle IRIS attests the burn transaction (domain 26)
4. **Mint** USDC on Arc Mainnet

## Supported Source Chains

- Ethereum
- Base
- Arbitrum
- Optimism
- Polygon
- Avalanche

## Setup

```bash
npm install
cp .env.local.example .env.local
# Set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
npm run dev
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect project ID from cloud.walletconnect.com |

## Notes

- Arc Mainnet is in **preview** state
- Bridges may take 5-10 minutes for attestation
- USDC is the native gas token on Arc
- CCTP domain for Arc: **26**
