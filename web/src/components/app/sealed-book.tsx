"use client";

import { LockSimpleIcon, LockSimpleOpenIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import type { WalletClient } from "viem";
import { readHandles, readOwed, type Agreement } from "@/lib/chain";
import { ADDR, DEMO_AUDITOR, NO_CAP } from "@/lib/config";
import { demoAuditorWallet, unseal } from "@/lib/fhe";
import { bnbFromUnits, pct, units } from "@/lib/format";
import { RUN } from "@/lib/proof";
import { explain } from "@/lib/tx";

type Book = { principal: bigint; fee: bigint; debt: bigint; collateral: bigint; initBps: bigint; callBps: bigint; liqBps: bigint; totalCap: bigint; owed: bigint | null };

const ZERO_HANDLE = `0x${"0".repeat(64)}` as `0x${string}`;

const ratioOf = (b: Pick<Book, "collateral" | "debt">, price: number) => (Number(b.collateral) * price) / Number(b.debt);

type Reader = { label: string; wallet: WalletClient };

export function SealedBook({ a, price, onRead, live = false, readers = [] }: { a: Agreement; price?: number; onRead?: (ratio: number | null, callBps: number) => void; live?: boolean; readers?: Reader[] }) {
  const { data: wallet } = useWalletClient();
  const { address } = useAccount();
  const [book, setBook] = useState<Book | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [message, setMessage] = useState("");
  const [sample, setSample] = useState(false);
  const [asDemo, setAsDemo] = useState(false);
  const recorded = Number(a.id) === RUN.agreement;
  const demoReader = a.auditor.account.toLowerCase() === DEMO_AUDITOR.address.toLowerCase();

  const open = async (reader: WalletClient | undefined = wallet, demo = false) => {
    if (!reader?.account) {
      setMessage("The wallet is not ready. Check that it is connected and on BSC testnet.");
      setState("error");
      return;
    }
    setState("busy");
    setMessage("");
    setAsDemo(demo);
    try {
      const h = await readHandles(a.id);
      const isBorrower = reader.account.address.toLowerCase() === a.borrower.toLowerCase();
      const owedHandle = isBorrower ? await readOwed(a.borrower, a.debtToken) : ZERO_HANDLE;
      const handles = [h.principal, h.fee, h.debt, h.collateral, h.initBps, h.callBps, h.liqBps, h.totalCap];
      const items = (owedHandle === ZERO_HANDLE ? handles : [...handles, owedHandle]).map((handle) => ({ handle, contract: ADDR.escrow }));
      const out = await unseal(reader, items);
      const next = {
        principal: out[h.principal],
        fee: out[h.fee],
        debt: out[h.debt],
        collateral: out[h.collateral],
        initBps: out[h.initBps],
        callBps: out[h.callBps],
        liqBps: out[h.liqBps],
        totalCap: out[h.totalCap],
        owed: owedHandle === ZERO_HANDLE ? (isBorrower ? 0n : null) : out[owedHandle],
      };
      setBook(next);
      if (onRead && price && next.debt > 0n) onRead(ratioOf(next, price), Number(next.callBps));
      setState("idle");
    } catch (e) {
      const text = explain(e);
      setMessage(/not (authorized|allowed)|\bacl\b/i.test(text) ? "This wallet has no read access to this agreement." : text);
      setState("error");
    }
  };

  const ratio = book && price && book.debt > 0n ? ratioOf(book, price) : null;
  const rows: Array<[string, string | null]> = [
    ["Principal", book ? `${units(book.principal)} cUSDC` : null],
    ["Fee", book ? `${units(book.fee)} cUSDC` : null],
    ["Debt now", book ? `${units(book.debt)} cUSDC` : null],
    ["Collateral", book ? `${bnbFromUnits(book.collateral)} cWBNB` : null],
    ["Opening ratio", book ? pct(book.initBps) : null],
    ["Call line", book ? pct(book.callBps) : null],
    ["Liquidation line", book ? pct(book.liqBps) : null],
    ["Cap on total borrowing", book ? (book.totalCap === NO_CAP ? "None" : `${units(book.totalCap)} cUSDC`) : null],
    ...(book && book.owed !== null ? [["Your total borrowing in Calpix", `${units(book.owed)} cUSDC`] as [string, string]] : []),
  ];

  return (
    <section id="book" className="leaf scroll-mt-6 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Encrypted terms and balances</h2>
        {demoReader && !(book && !asDemo) && (
          <button type="button" className="cx-btn cx-btn-solid h-9 px-3 text-[13px]" disabled={state === "busy"} onClick={() => open(demoAuditorWallet(), true)}>
            <LockSimpleOpenIcon size={15} weight="bold" />
            {state === "busy" && asDemo ? "Decrypting through Zama's KMS" : book ? "Decrypt again" : "No wallet? Decrypt as the public demo auditor"}
          </button>
        )}
        {readers.map((r) => (
          <button key={r.label} type="button" className="cx-btn h-9 px-3 text-[13px]" disabled={state === "busy"} onClick={() => open(r.wallet)}>
            <LockSimpleOpenIcon size={15} weight="bold" />
            Decrypt as the {r.label}
          </button>
        ))}
        {address && readers.length === 0 && (
          <button type="button" className="cx-btn h-9 px-3 text-[13px]" disabled={state === "busy"} onClick={() => open()}>
            {book ? <LockSimpleOpenIcon size={15} weight="bold" /> : <LockSimpleIcon size={15} weight="bold" />}
            {state === "busy" ? "Sign in wallet" : book ? "Read again" : "Decrypt"}
          </button>
        )}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{label}</dt>
            <dd className="mt-1 font-mono text-[15px]">{value ?? <span className="sealed">0x•••••••</span>}</dd>
          </div>
        ))}
      </dl>
      {ratio !== null && (
        <p className="mt-5 border-t border-crease pt-4 text-sm">
          Ratio at the current price:{" "}
          <span
            className={`font-mono font-semibold ${
              book && ratio * 1e4 < Number(book.callBps) ? "text-coral" : "text-tide"
            }`}
          >
            {(ratio * 100).toFixed(1)}%
          </span>
          <span className="text-dim"> · computed in this browser, never published</span>
        </p>
      )}
      {message && <p className="mt-4 text-sm text-coral">{message}</p>}
      {!address && !demoReader && readers.length === 0 && <p className="mt-4 text-sm text-dim">Connect the wallet of the lender, the borrower or the auditor to decrypt.</p>}
      {demoReader && !(book && !asDemo) && (
        <div className="mt-5 border-t border-crease pt-4">
          {book && asDemo && (
            <p className="max-w-[62ch] text-xs text-paper/80">
              Decrypted just now from the chain by Zama&apos;s KMS: the principal, the fee, the three lines and the cap are the terms
              this loan ran on.{(a.status === "Liquidated" || a.status === "Closed") && " Debt and collateral read zero because the loan has ended."}
            </p>
          )}
          <p className="mt-3 max-w-[62ch] text-xs text-dim">
            {live
              ? "The lender and borrower keys are in this tab, so each party reads its own loan. The terms also name a demo auditor whose testnet key is public: an outsider with that key reads the same numbers, and anyone without a key reads none. Decrypt again after each step to see debt and collateral change."
              : "After this loan ended, the lender proposed and the borrower accepted a demo auditor whose testnet key is public, so anyone can check that the numbers come from the chain. This browser signs with that key and Zama's KMS decrypts the ciphertexts above."}{" "}
            The demo auditor can read and pass on what it reads; it cannot check, publish or move funds.
          </p>
        </div>
      )}
      {recorded && ((!book && !demoReader) || (book !== null && asDemo)) && (
        <div className="mt-5 border-t border-crease pt-4">
          <button type="button" className="cx-btn h-9 px-3 text-[13px]" aria-expanded={sample} onClick={() => setSample((v) => !v)}>
            {sample ? <LockSimpleIcon size={15} weight="bold" /> : <LockSimpleOpenIcon size={15} weight="bold" />}
            {sample ? "Hide the recorded values" : asDemo ? "Show the values during the loan" : "No wallet? Show what the lender reads"}
          </button>
          {sample && (
            <>
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {RUN.book.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[11px] tracking-[0.14em] text-dim uppercase">{label}</dt>
                    <dd className="mt-1 font-mono text-[15px] text-peach">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 max-w-[62ch] text-xs text-dim">
                These are the balances the parties decrypted while the loan was live on {RUN.date}, as the run script logged them.
                They cannot be decrypted again because the contract has since set them to zero. A party&apos;s wallet decrypted these during the loan; now that it has ended, debt and collateral read zero. Testnet demo amounts.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
