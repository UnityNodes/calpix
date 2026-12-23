"use client";

import { LockSimpleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { decodeEventLog, isAddress, parseUnits, zeroAddress } from "viem";
import { Steps } from "@/components/app/steps";
import { demoFeedsAbi } from "@/lib/abi";
import { readDemoFeed } from "@/lib/chain";
import { NO_CAP, ADDR, DEMO_AUDITOR } from "@/lib/config";
import { escrowAbi } from "@/lib/escrow-abi";
import { encrypt64 } from "@/lib/fhe";
import { useRunner } from "@/lib/hooks";

const TERM = [
  { label: "1 day (demo)", seconds: 86400 },
  { label: "7 days", seconds: 7 * 86400 },
  { label: "30 days", seconds: 30 * 86400 },
  { label: "90 days", seconds: 90 * 86400 },
];
const DEMO = "demo";
const DEMO_START_PRICE = 600n * 10n ** 8n;
const PRICE_AGE = { demo: 86400, chainlink: 3600 };

const CURE = [
  { label: "2 minutes (demo)", seconds: 120 },
  { label: "1 hour", seconds: 3600 },
  { label: "12 hours", seconds: 43200 },
  { label: "24 hours", seconds: 86400 },
];

function Field({ label, hint, sealed, children }: { label: string; hint?: string; sealed?: boolean; children: ReactNode }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="flex items-center gap-1.5 text-[11px] tracking-[0.16em] text-dim uppercase">
        {sealed && <LockSimpleIcon size={12} weight="bold" className="shrink-0 text-peach" />}
        {label}
      </span>
      {children}
      {hint && <span className="text-xs text-dim">{hint}</span>}
    </label>
  );
}

export default function NewAgreement() {
  const router = useRouter();
  const { run, write, step, steps, error, busy, address } = useRunner();
  const [form, setForm] = useState({
    borrower: "",
    auditor: "",
    feed: DEMO as string,
    cure: 120,
    term: 30 * 86400,
    fee: "0.1",
    penalty: "5",
    principal: "10",
    init: "174",
    call: "153",
    liq: "143",
    cap: "",
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const bps = (v: string) => BigInt(Math.round(Number(v) * 100));
  const amount = (v: string) => (/^\d{1,12}(\.\d{1,6})?$/.test(v) ? parseUnits(v, 6) : null);
  const percent = (v: string) => /^\d{1,5}(\.\d{1,2})?$/.test(v);
  const principal = amount(form.principal);
  const fee = form.fee === "" ? 0n : amount(form.fee);
  const cap = form.cap === "" ? NO_CAP : amount(form.cap);
  const ratiosOk =
    [form.init, form.call, form.liq].every(percent) &&
    Number(form.init) >= Number(form.call) &&
    Number(form.call) >= Number(form.liq) &&
    Number(form.liq) >= 100;
  const borrowerOk = isAddress(form.borrower) && form.borrower.toLowerCase() !== address?.toLowerCase();
  const publicAuditor = form.auditor.toLowerCase() === DEMO_AUDITOR.address.toLowerCase();
  const auditorOk =
    form.auditor === "" || (isAddress(form.auditor) && form.auditor.toLowerCase() !== form.borrower.toLowerCase() && !publicAuditor);
  const amountsOk = principal !== null && principal > 0n && fee !== null && fee <= principal && cap !== null && cap >= principal + fee;
  const feeOk = fee !== null && principal !== null && fee <= principal;
  const capOk = cap !== null && principal !== null && fee !== null && cap >= principal + fee;
  const penaltyOk = percent(form.penalty) && Number(form.penalty) <= 20;
  const valid = Boolean(address) && borrowerOk && auditorOk && ratiosOk && amountsOk && penaltyOk;

  const submit = () =>
    run(async () => {
      if (!address) throw new Error("Connect a wallet first");
      let priceFeed = form.feed as `0x${string}`;
      if (form.feed === DEMO) {
        priceFeed = await readDemoFeed(address);
        if (priceFeed === zeroAddress) {
          await write("Create your own demo price feed", {
            address: ADDR.demoFeeds,
            abi: demoFeedsAbi,
            functionName: "create",
            args: [DEMO_START_PRICE],
          });
          priceFeed = await readDemoFeed(address);
        }
      }
      const sealed = await step("Encrypt principal, fee, ratios and the borrowing cap in this browser", () =>
        encrypt64(address, [parseUnits(form.principal, 6), parseUnits(form.fee || "0", 6), bps(form.init), bps(form.call), bps(form.liq), form.cap === "" ? NO_CAP : parseUnits(form.cap, 6)]),
      );
      const params = {
        borrower: form.borrower as `0x${string}`,
        auditor: (form.auditor || zeroAddress) as `0x${string}`,
        auditorUntil: form.auditor ? BigInt(Math.floor(Date.now() / 1000) + 30 * 86400) : 0n,
        collateralToken: ADDR.cwbnb,
        debtToken: ADDR.cusdc,
        priceFeed,
        cureWindow: form.cure,
        term: form.term,
        maxPriceAge: form.feed === DEMO ? PRICE_AGE.demo : PRICE_AGE.chainlink,
        penaltyBps: Number(bps(form.penalty)),
      };
      const receipt = await write("Open the agreement", {
        address: ADDR.escrow,
        abi: escrowAbi,
        functionName: "open",
        args: [params, ...sealed.handles, sealed.proof],
      });
      for (const log of receipt.logs) {
        try {
          const ev = decodeEventLog({ abi: escrowAbi, data: log.data, topics: log.topics });
          if (ev.eventName === "Opened") {
            router.push(`/app/a/${(ev.args as { id: bigint }).id}`);
            return;
          }
        } catch {}
      }
    });

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
      <div>
        <h1 className="font-display text-[clamp(1.5rem,5vw,3.4rem)] leading-none font-extrabold text-peach uppercase">New agreement</h1>
        <p className="mt-2 max-w-[60ch] text-sm text-paper/70">
          You are the lender. Fields with a lock are encrypted before they leave this page; the rest is public on chain.
        </p>

        <div className="mt-8 grid gap-8">
          <fieldset className="leaf grid items-start gap-5 p-5 md:grid-cols-2 md:p-6">
            <legend className="sr-only">Parties</legend>
            <Field label="Borrower address" hint={form.borrower && !borrowerOk ? "Enter another wallet's address." : undefined}>
              <input className="cx-input" value={form.borrower} onChange={set("borrower")} placeholder="0x…" spellCheck={false} />
            </Field>
            <Field label="Auditor address, optional" hint={publicAuditor ? "This is the public demo auditor. Its key is published, so anyone could read this agreement." : "Gets read access once the borrower accepts, until 30 days from now."}>
              <input className="cx-input" value={form.auditor} onChange={set("auditor")} placeholder="0x…" spellCheck={false} />
            </Field>
          </fieldset>

          <fieldset className="leaf grid items-start gap-5 p-5 md:grid-cols-2 md:p-6">
            <legend className="sr-only">Sealed terms</legend>
            <Field label="Principal, cUSDC" sealed>
              <input className="cx-input" inputMode="decimal" value={form.principal} onChange={set("principal")} />
            </Field>
            <Field label="Fee, cUSDC" sealed hint={feeOk ? "Added to the debt at the draw. Nobody else sees what the credit costs." : "Between zero and the principal."}>
              <input className="cx-input" inputMode="decimal" value={form.fee} onChange={set("fee")} />
            </Field>
            <Field label="Opening ratio, %" sealed hint="Collateral value over debt needed to draw.">
              <input className="cx-input" inputMode="decimal" value={form.init} onChange={set("init")} />
            </Field>
            <Field label="Call line, %" sealed hint="Below this, a check starts the time to top up.">
              <input className="cx-input" inputMode="decimal" value={form.call} onChange={set("call")} />
            </Field>
            <Field
              label="Liquidation line, %"
              sealed
              hint={ratiosOk ? "Below this, a check makes the loan liquidatable at once." : "Keep opening ≥ call ≥ liquidation ≥ 100."}
            >
              <input className="cx-input" inputMode="decimal" value={form.liq} onChange={set("liq")} />
            </Field>
            <Field
              label="Cap on the borrower's total borrowing, cUSDC, optional"
              sealed
              hint={
                capOk
                  ? "Counts every Calpix loan of this borrower in cUSDC, from any lender. Above it the loan is not paid out, or goes into a margin call. You learn only whether the cap holds."
                  : "The cap has to cover this loan and its fee."
              }
            >
              <input className="cx-input" inputMode="decimal" value={form.cap} onChange={set("cap")} placeholder="No cap" />
            </Field>
          </fieldset>

          <fieldset className="leaf grid items-start gap-5 p-5 md:grid-cols-2 md:p-6">
            <legend className="sr-only">Public terms</legend>
            <Field label="Price feed">
              <select className="cx-input" value={form.feed} onChange={set("feed")}>
                <option value={DEMO}>Demo BNB/USD, you set the price</option>
                <option value={ADDR.chainlinkBnbUsd}>Chainlink BNB/USD</option>
              </select>
            </Field>
            <Field label="Time to top up after a call">
              <select className="cx-input" value={form.cure} onChange={(e) => setForm((f) => ({ ...f, cure: Number(e.target.value) }))}>
                {CURE.map((c) => (
                  <option key={c.seconds} value={c.seconds}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Term" hint="After it, unpaid debt counts as short whatever the price.">
              <select className="cx-input" value={form.term} onChange={(e) => setForm((f) => ({ ...f, term: Number(e.target.value) }))}>
                {TERM.map((t) => (
                  <option key={t.seconds} value={t.seconds}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Penalty, %" hint="Up to 20%.">
              <input className="cx-input" inputMode="decimal" value={form.penalty} onChange={set("penalty")} />
            </Field>
          </fieldset>
        </div>
      </div>

      <aside className="grid content-start gap-4 lg:sticky lg:top-8">
        <div className="leaf p-5">
          <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Collateral and loan</h2>
          <p className="mt-3 text-sm text-paper/75">Borrower pledges cWBNB, lender lends cUSDC. Both are ERC-7984 confidential tokens on BSC testnet: cUSDC is Zama&apos;s mock, cWBNB is our wrapper over WBNB.</p>
          <button type="button" className="cx-btn cx-btn-solid mt-5 w-full justify-center" disabled={!valid || busy} onClick={submit}>
            {busy ? "Working" : address ? "Encrypt and open" : "Connect a wallet above first"}
          </button>
          <Steps steps={steps} error={error} />
        </div>
      </aside>
    </div>
  );
}
