import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "Arc Bridge - CCTP v2 USDC Bridge to Arc Mainnet",
  description: "Bridge USDC to Arc Mainnet via Circle CCTP v2. Cross-chain transfers from Ethereum, Base, Arbitrum, Optimism, Polygon, and Avalanche.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
