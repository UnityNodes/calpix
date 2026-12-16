"use client";

import { toHex, type WalletClient } from "viem";
import { ADDR, RELAYER_CONFIG } from "./config";

type EncryptedInput = { add64: (v: bigint) => EncryptedInput; encrypt: () => Promise<{ handles: Uint8Array[]; inputProof: Uint8Array }> };

type Instance = {
  createEncryptedInput: (contract: string, user: string) => EncryptedInput;
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contracts: string[],
    start: number,
    days: number,
  ) => {
    domain: Record<string, unknown>;
    types: Record<string, Array<{ name: string; type: string }>>;
    message: Record<string, unknown>;
  };
  userDecrypt: (
    pairs: Array<{ handle: string; contractAddress: string }>,
    privateKey: string,
    publicKey: string,
    signature: string,
    contracts: string[],
    user: string,
    start: number,
    days: number,
  ) => Promise<Record<string, bigint | boolean | string>>;
  publicDecrypt: (handles: string[]) => Promise<{ clearValues: Record<string, bigint | boolean | string>; decryptionProof: `0x${string}` }>;
};

type RelayerGlobal = {
  initSDK: (params?: { tfheParams?: string; kmsParams?: string }) => Promise<unknown>;
  createInstance: (config: unknown) => Promise<Instance>;
};

declare global {
  interface Window {
    relayerSDK?: RelayerGlobal;
  }
}

let instancePromise: Promise<Instance> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.relayerSDK) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the Zama relayer SDK"));
    document.head.appendChild(script);
  });
}

export function relayer() {
  if (!instancePromise) {
    instancePromise = (async () => {
      await loadScript("/relayer/relayer-sdk-umd.js");
      const sdk = window.relayerSDK;
      if (!sdk) throw new Error("Zama relayer SDK did not initialise");
      await sdk.initSDK({ tfheParams: "/relayer/tfhe_bg.wasm", kmsParams: "/relayer/kms_lib_bg.wasm" });
      return sdk.createInstance(RELAYER_CONFIG);
    })();
    instancePromise.catch(() => {
      instancePromise = null;
    });
  }
  return instancePromise;
}

export async function encrypt64(user: `0x${string}`, values: bigint[]) {
  const instance = await relayer();
  const input = instance.createEncryptedInput(ADDR.escrow, user);
  for (const v of values) input.add64(v);
  const { handles, inputProof } = await input.encrypt();
  return { handles: handles.map((h) => toHex(h)), proof: toHex(inputProof) };
}

export type Sealed = { handle: `0x${string}`; contract: `0x${string}` };

export async function unseal(wallet: WalletClient, items: Sealed[]) {
  const account = wallet.account;
  if (!account) throw new Error("Connect a wallet first");
  const live = items.filter((i) => BigInt(i.handle) !== 0n);
  const instance = await relayer();
  const keypair = instance.generateKeypair();
  const start = Math.floor(Date.now() / 1000);
  const days = 1;
  const contracts = [...new Set(live.map((i) => i.contract))];
  const typed = instance.createEIP712(keypair.publicKey, contracts, start, days);
  const signature = await wallet.signTypedData({
    account,
    domain: typed.domain as never,
    types: { UserDecryptRequestVerification: typed.types.UserDecryptRequestVerification },
    primaryType: "UserDecryptRequestVerification",
    message: typed.message as never,
  });
  const result = live.length
    ? await instance.userDecrypt(
        live.map((i) => ({ handle: i.handle, contractAddress: i.contract })),
        keypair.privateKey,
        keypair.publicKey,
        signature.replace("0x", ""),
        contracts,
        account.address,
        start,
        days,
      )
    : {};
  return Object.fromEntries(items.map((i) => [i.handle, BigInt(i.handle) === 0n ? 0n : BigInt(result[i.handle] as bigint)]));
}

export async function revealBit(handle: `0x${string}`) {
  const instance = await relayer();
  const res = await instance.publicDecrypt([handle]);
  return { result: Boolean(res.clearValues[handle]), proof: res.decryptionProof };
}
