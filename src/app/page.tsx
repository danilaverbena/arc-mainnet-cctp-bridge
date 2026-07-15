"use client";

import dynamic from "next/dynamic";

const Bridge = dynamic(() => import("@/components/Bridge"), { ssr: false });

export default function Home() {
  return (
    <main className="flex-1 flex flex-col items-center px-4 py-8 gap-6 max-w-2xl mx-auto w-full">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-tight">Arc Bridge</h1>
        <p className="text-xs text-white/35 mt-1">
          Bridge USDC to Arc Mainnet via Circle CCTP v2
        </p>
      </div>
      <Bridge />
    </main>
  );
}
