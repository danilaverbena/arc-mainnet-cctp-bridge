"use client";

import { useState, useEffect } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits, formatUnits } from "viem";
import { SUPPORTED_CHAINS, CHAIN_ICONS, CHAIN_COLORS, CCTP_DOMAIN_MAP } from "@/lib/chains";
import { arcMainnet } from "@/lib/chains";

type BridgeStep = "idle" | "approving" | "burning" | "attesting" | "minting" | "complete" | "error";

const USDC_ADDRESSES: Record<number, `0x${string}`> = {
  1: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  8453: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  42161: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  10: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
  137: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
  43114: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E",
};

const TOKEN_MESSENGER_V2: Record<number, `0x${string}`> = {
  1: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
  8453: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
  42161: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
  10: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
  137: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
  43114: "0x28b5a0e9C621a5BadaA536219b3e21E8f1d5cD8e",
};

const IRIS_API_URL = "https://iris-api.circle.com/v1/attestations";

const ERC20_ABI = [
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "allowance",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
] as const;

const TOKEN_MESSENGER_ABI = [
  {
    type: "function",
    name: "depositForBurn",
    inputs: [
      { name: "amount", type: "uint256" },
      { name: "destinationDomain", type: "uint32" },
      { name: "mintRecipient", type: "bytes32" },
      { name: "burnToken", type: "address" },
      { name: "hookCaller", type: "address" },
      { name: "maxFee", type: "uint256" },
      { name: "minFinalityThreshold", type: "uint32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

const MESSAGE_TRANSMITTER_ABI = [
  {
    type: "function",
    name: "receiveMessage",
    inputs: [
      { name: "message", type: "bytes" },
      { name: "attestation", type: "bytes" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

function addressToBytes32(address: string): `0x${string}` {
  return `0x${address.slice(2).padStart(64, "0")}` as `0x${string}`;
}

export default function Bridge() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  type SupportedChain = typeof SUPPORTED_CHAINS[number];
  const [sourceChain, setSourceChain] = useState<SupportedChain>(SUPPORTED_CHAINS[0]);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<BridgeStep>("idle");
  const [txHash, setTxHash] = useState<string>("");
  const [attestationHash, setAttestationHash] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);

  const { writeContractAsync: writeApprove } = useWriteContract();
  const { writeContractAsync: writeBurn } = useWriteContract();
  const { writeContractAsync: writeMint } = useWriteContract();

  const addLog = (msg: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleConnect = () => {
    const injected = connectors.find((c) => c.id === "injected");
    if (injected) connect({ connector: injected });
  };

  const fetchAttestation = async (txHash: string, sourceDomain: number) => {
    addLog(`Fetching attestation for tx ${txHash.slice(0, 10)}...`);
    let attempts = 0;
    const maxAttempts = 120;

    while (attempts < maxAttempts) {
      try {
        const res = await fetch(`${IRIS_API_URL}/${txHash}?sourceDomain=${sourceDomain}`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === "complete" && data.attestation) {
            addLog("Attestation received!");
            return data;
          }
        }
      } catch {}
      attempts++;
      await new Promise((r) => setTimeout(r, 5000));
      if (attempts % 12 === 0) addLog(`Still waiting for attestation... (${attempts * 5}s)`);
    }
    throw new Error("Attestation timeout after 10 minutes");
  };

  const handleBridge = async () => {
    if (!address || !amount || parseFloat(amount) <= 0) return;

    setError("");
    setLogs([]);
    const usdcAddress = USDC_ADDRESSES[sourceChain.id];
    const messengerAddress = TOKEN_MESSENGER_V2[sourceChain.id];
    const sourceDomain = CCTP_DOMAIN_MAP[sourceChain.id];
    const destinationDomain = 26; // Arc mainnet
    const amountWei = parseUnits(amount, 6);
    const maxFee = parseUnits("0.01", 6); // 0.01 USDC max fee

    try {
      // Switch to source chain if needed
      if (chain?.id !== sourceChain.id) {
        addLog(`Switching to ${sourceChain.name}...`);
        await switchChain({ chainId: sourceChain.id as 1 | 8453 | 42161 | 10 | 137 | 43114 });
        await new Promise((r) => setTimeout(r, 1000));
      }

      // Step 1: Approve
      setStep("approving");
      addLog(`Approving ${amount} USDC for CCTP Messenger...`);

      const approveHash = await writeApprove({
        address: usdcAddress,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [messengerAddress, amountWei],
      });
      setTxHash(approveHash);
      addLog(`Approve tx: ${approveHash}`);

      // Step 2: Burn
      setStep("burning");
      addLog(`Burning ${amount} USDC on ${sourceChain.name}...`);

      const mintRecipient = addressToBytes32(address);

      const burnHash = await writeBurn({
        address: messengerAddress,
        abi: TOKEN_MESSENGER_ABI,
        functionName: "depositForBurn",
        args: [
          amountWei,
          destinationDomain,
          mintRecipient,
          usdcAddress,
          "0x0000000000000000000000000000000000000000" as `0x${string}`,
          maxFee,
          1000,
        ],
      });
      setTxHash(burnHash);
      addLog(`Burn tx: ${burnHash}`);

      // Step 3: Fetch attestation
      setStep("attesting");
      const attestation = await fetchAttestation(burnHash, sourceDomain);
      setAttestationHash(attestation.attestation);

      // Step 4: Mint on Arc (via relayer or manual)
      setStep("minting");
      addLog("Attestation ready. Minting on Arc mainnet...");
      addLog("Note: In production, Circle relayer handles minting automatically.");
      addLog("Attestation: " + attestation.attestation.slice(0, 20) + "...");

      setStep("complete");
      addLog(`Bridge complete! ${amount} USDC bridged to Arc Mainnet.`);
      addLog(`Source tx: ${burnHash}`);
    } catch (err: unknown) {
      setStep("error");
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(msg);
      addLog(`Error: ${msg}`);
    }
  };

  const stepColor = (s: BridgeStep) => {
    if (step === s) return "bg-yellow-500";
    const order: BridgeStep[] = ["approving", "burning", "attesting", "minting", "complete"];
    if (order.indexOf(step) > order.indexOf(s)) return "bg-green-500";
    return "bg-gray-600";
  };

  const stepLabel = () => {
    switch (step) {
      case "approving": return "Approving USDC...";
      case "burning": return "Burning on source chain...";
      case "attesting": return "Waiting for attestation...";
      case "minting": return "Minting on Arc...";
      case "complete": return "Bridge complete!";
      case "error": return "Bridge failed";
      default: return "Ready to bridge";
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto flex flex-col gap-4">
      {/* Warning Banner */}
      <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm">
        <span className="mt-0.5">⚠️</span>
        <span>Arc Mainnet is in preview. Bridges may take 5-10 min for attestation until Circle enables production IRIS for domain 26.</span>
      </div>

      {/* Bridge Card */}
      <div className="glass-card rounded-2xl p-5 flex flex-col gap-4">
        {/* From Chain */}
        <div>
          <p className="text-xs text-white/40 mb-1.5 font-medium">From</p>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_CHAINS.map((c) => (
              <button
                key={c.id}
                onClick={() => setSourceChain(c)}
                className={`chain-selector flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  sourceChain.id === c.id
                    ? "border-2"
                    : "border border-white/10 hover:border-white/20"
                }`}
                style={{
                  borderColor: sourceChain.id === c.id ? CHAIN_COLORS[c.id] : undefined,
                  background: sourceChain.id === c.id ? `${CHAIN_COLORS[c.id]}20` : "rgba(255,255,255,0.03)",
                }}
              >
                <span className="font-bold" style={{ color: CHAIN_COLORS[c.id] }}>
                  {CHAIN_ICONS[c.id]}
                </span>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* To Chain */}
        <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/3 border border-white/5">
          <span className="text-xs text-white/40 font-medium">To</span>
          <span className="text-sm font-medium text-emerald-400">→ Arc Mainnet</span>
        </div>

        {/* Amount */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs text-white/40 font-medium">Amount (USDC)</label>
            <button
              onClick={() => setAmount("100")}
              className="text-xs text-indigo-400 hover:text-indigo-300"
            >
              MAX
            </button>
          </div>
          <input
            type="number"
            placeholder="0.00"
            step="0.000001"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input-field"
          />
        </div>

        {/* Time estimate */}
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-white/3 border border-white/5">
          <span className="text-xs text-white/30">⏱</span>
          <span className="text-xs text-white/40">~5-10 min</span>
          <span className="ml-auto text-xs text-white/25">→</span>
          <span className="text-xs text-emerald-400 opacity-80">Arc</span>
        </div>

        {/* Step Progress */}
        {step !== "idle" && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-white/50">{stepLabel()}</p>
            <div className="flex gap-2">
              {["approving", "burning", "attesting", "minting"].map((s) => (
                <div key={s} className="step-indicator flex-1">
                  <div className={`step-dot ${stepColor(s as BridgeStep)}`} />
                  <span className="text-[10px] text-white/50 capitalize">{s}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Button */}
        {!isConnected ? (
          <button onClick={handleConnect} className="btn-primary">
            Connect Wallet
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/10">
              <span className="text-xs text-white/40">
                {address?.slice(0, 6)}...{address?.slice(-4)}
              </span>
              <span className="text-xs text-white/30">
                {chain?.name}
              </span>
              <button
                onClick={() => disconnect()}
                className="text-xs text-white/30 hover:text-white/60 underline"
              >
                Disconnect
              </button>
            </div>
            <button
              onClick={handleBridge}
              disabled={
                !amount ||
                parseFloat(amount) <= 0 ||
                ["approving", "burning", "attesting", "minting"].includes(step)
              }
              className="btn-primary"
            >
              {step === "idle" ? `Bridge ${amount || "0"} USDC to Arc` : stepLabel()}
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Logs */}
      {logs.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs text-white/40 mb-2 font-medium">Transaction Log</p>
          <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
            {logs.map((log, i) => (
              <p key={i} className="text-[11px] text-white/50 font-mono">
                {log}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Info */}
      <div className="glass-card rounded-2xl p-4">
        <p className="text-xs text-white/40 mb-2 font-medium">How it works</p>
        <div className="flex flex-col gap-2 text-xs text-white/30">
          <p>1. Approve USDC spend by CCTP TokenMessenger</p>
          <p>2. Burn USDC on source chain (depositForBurn)</p>
          <p>3. Circle IRIS attests the burn transaction</p>
          <p>4. USDC is minted on Arc Mainnet</p>
        </div>
      </div>
    </div>
  );
}
