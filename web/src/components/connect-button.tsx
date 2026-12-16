"use client";

import { WalletIcon } from "@phosphor-icons/react";
import { bscTestnet } from "viem/chains";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { short } from "@/lib/format";

export function ConnectButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  if (!isConnected) {
    const connector = connectors[0];
    return (
      <button
        className="cx-btn"
        type="button"
        disabled={isPending || !connector}
        onClick={() => connector && connect({ connector, chainId: bscTestnet.id })}
      >
        <WalletIcon size={18} weight="bold" />
        {isPending ? "Connecting" : "Connect wallet"}
      </button>
    );
  }

  if (chainId !== bscTestnet.id) {
    return (
      <button className="cx-btn" type="button" onClick={() => switchChain({ chainId: bscTestnet.id })}>
        Switch to BSC testnet
      </button>
    );
  }

  return (
    <button className="cx-btn font-mono text-[13px]" type="button" onClick={() => disconnect()} title="Disconnect">
      {short(address!)}
    </button>
  );
}
