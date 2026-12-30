"use client";

import { ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet as bscFhe, type FheChain } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import { createWalletClient, custom, type EIP1193Provider, type WalletClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import { publicClient } from "./chain";
import { ADDR, DEMO_AUDITOR, RPC_URL, RPC_URLS } from "./config";
import { transportFor } from "./rpc";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

const chain = { ...bscFhe, network: RPC_URL } as const satisfies FheChain;
export const ACL_ADDRESS = chain.aclContractAddress as `0x${string}`;
const sdks = new Map<string, ZamaSDK>();

function sdkFor(walletClient: WalletClient) {
  const key = walletClient.account?.address.toLowerCase() ?? "";
  const known = sdks.get(key);
  if (known) return known;
  const sdk = new ZamaSDK(
    createConfig({
      chains: [chain],
      publicClient: publicClient as never,
      walletClient,
      relayers: { [chain.id]: web() },
      telemetry: "off",
    }),
  );
  sdks.set(key, sdk);
  return sdk;
}

function injected(user: `0x${string}`) {
  if (!window.ethereum) throw new Error("No browser wallet found");
  return createWalletClient({ account: user, chain: bscTestnet, transport: custom(window.ethereum) });
}

export async function encrypt64With(wallet: WalletClient, values: bigint[], contract: `0x${string}` = ADDR.escrow) {
  if (!wallet.account) throw new Error("Connect a wallet first");
  const { encryptedValues, inputProof } = await sdkFor(wallet).encrypt({
    values: values.map((value) => ({ type: "euint64", value })),
    contractAddress: contract,
    userAddress: wallet.account.address,
  });
  return { handles: [...encryptedValues] as `0x${string}`[], proof: inputProof as `0x${string}` };
}

export function encrypt64(user: `0x${string}`, values: bigint[]) {
  return encrypt64With(injected(user), values);
}

export function localWallet(key: `0x${string}`) {
  return createWalletClient({ account: privateKeyToAccount(key), chain: bscTestnet, transport: transportFor(RPC_URLS) });
}

export function demoAuditorWallet() {
  return localWallet(DEMO_AUDITOR.key);
}

export type Sealed = { handle: `0x${string}`; contract: `0x${string}` };

export async function unseal(wallet: WalletClient, items: Sealed[]) {
  if (!wallet.account) throw new Error("Connect a wallet first");
  const out = await sdkFor(wallet).decryption.decryptValues(
    items.map((i) => ({ encryptedValue: i.handle, contractAddress: i.contract })),
  );
  return Object.fromEntries(
    items.map((i) => {
      const value = out[i.handle];
      if (value === undefined) throw new Error("Zama's relayer returned no value for one of the ciphertexts. Try again.");
      return [i.handle, BigInt(value as bigint | boolean)];
    }),
  );
}

export async function revealBit(handle: `0x${string}`, wallet?: WalletClient) {
  const sdk = wallet ? sdkFor(wallet) : ([...sdks.values()][0] ?? sdkFor(injected(await firstAccount())));
  const res = await sdk.decryption.decryptPublicValues([handle]);
  if (!(handle in res.clearValues)) throw new Error("Zama's relayer returned no value for the published bit. Try again.");
  return { result: Boolean(res.clearValues[handle]), proof: res.decryptionProof as `0x${string}` };
}

async function firstAccount() {
  const [account] = (await window.ethereum?.request({ method: "eth_accounts" })) ?? [];
  if (!account) throw new Error("Connect a wallet first");
  return account as `0x${string}`;
}
