"use client";

import { WalletIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { bscTestnet } from "viem/chains";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { short } from "@/lib/format";
import { RUN } from "@/lib/proof";

export function ConnectButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, error: switchError } = useSwitchChain();
  const [noWallet, setNoWallet] = useState(false);

  if (!isConnected) {
    const connector = connectors[0];
    const start = () => {
      if (!connector || !window.ethereum) return setNoWallet(true);
      setNoWallet(false);
      connect({ connector, chainId: bscTestnet.id });
    };
    return (
      <div className="relative">
        <button className="cx-btn" type="button" disabled={isPending} onClick={start}>
          <WalletIcon size={18} weight="bold" />
          {isPending ? "Connecting" : "Connect wallet"}
        </button>
        {(noWallet || connectError) && (
          <p role="status" className="absolute right-0 z-30 mt-2 w-72 border border-crease bg-ink p-3 text-left text-xs leading-relaxed text-paper/85">
            {noWallet ? "No browser wallet found. Install MetaMask to act on agreements. " : "The wallet did not connect. Try again. "}
            <Link href={`/app/a/${RUN.agreement}`} className="text-peach underline underline-offset-2" onClick={() => setNoWallet(false)}>
              Agreement #{RUN.agreement} reads without a wallet.
            </Link>
          </p>
        )}
      </div>
    );
  }

  if (chainId !== bscTestnet.id) {
    return (
      <div className="relative">
        <button className="cx-btn" type="button" onClick={() => switchChain({ chainId: bscTestnet.id })}>
          Switch to BSC testnet
        </button>
        {switchError && (
          <p role="status" className="absolute right-0 z-30 mt-2 w-72 border border-crease bg-ink p-3 text-left text-xs text-paper/85">
            The wallet did not switch. Add BSC testnet (chain 97) in the wallet and try again.
          </p>
        )}
      </div>
    );
  }

  return (
    <button className="cx-btn font-mono text-[13px]" type="button" onClick={() => disconnect()} title="Disconnect" aria-label={`Disconnect ${short(address!)}`}>
      {short(address!)}
    </button>
  );
}
