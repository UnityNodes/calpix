"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { DitherGlyph } from "@/components/bit/glyph";
import { publicBit } from "@/components/bit/status-bit";
import { statusLabel, statusTone } from "@/components/app/status-strip";
import { WalletPrep } from "@/components/app/wallet-prep";
import { Numeral } from "@/components/glyphs";
import type { Agreement } from "@/lib/chain";
import { DEMO_AUDITOR, TOKENS, feedInfo } from "@/lib/config";
import { duration, short } from "@/lib/format";
import { useAgreements } from "@/lib/hooks";

function roleOf(a: Agreement, me?: string) {
  if (!me) return null;
  const m = me.toLowerCase();
  if (a.lender.toLowerCase() === m) return "Lender";
  if (a.borrower.toLowerCase() === m) return "Borrower";
  if (a.auditor.account.toLowerCase() === m || a.auditor.proposed.toLowerCase() === m) return "Auditor";
  return null;
}

const openToAll = (a: Agreement) => a.auditor.account.toLowerCase() === DEMO_AUDITOR.address.toLowerCase();

function Row({ a, role }: { a: Agreement; role: string | null }) {
  const bit = publicBit(a.status);
  return (
    <li>
      <Link
        href={`/app/a/${a.id}`}
        className="leaf grid grid-cols-[3rem_3rem_1fr_auto] items-center gap-4 px-4 py-3 transition-colors hover:border-peach/50 md:grid-cols-[3.5rem_4rem_1.2fr_1fr_1fr_auto] md:px-5"
      >
        <DitherGlyph text={bit.text} tone={bit.tone} cell={3} className="h-12 w-full" label={`public bit ${bit.text}, ${bit.says}`} />
        <span className="font-display text-lg font-bold">#{a.id.toString()}</span>
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${statusTone(a.status)}`}>{statusLabel(a.status)}</p>
          <p className="truncate font-mono text-[12px] text-dim">
            {short(a.lender)} → {short(a.borrower)}
          </p>
        </div>
        <p className="hidden text-sm text-paper/80 md:block">
          {TOKENS[a.collateralToken.toLowerCase()]?.symbol ?? short(a.collateralToken)} for{" "}
          {TOKENS[a.debtToken.toLowerCase()]?.symbol ?? short(a.debtToken)}
        </p>
        <p className="hidden text-sm text-dim md:block">
          {feedInfo(a.priceFeed).demo ? "Demo price" : "Chainlink"} · {duration(a.cureWindow)} to top up
        </p>
        <span className="text-right text-[11px] tracking-[0.14em] text-peach uppercase">{role ?? (openToAll(a) ? "No wallet needed" : "")}</span>
      </Link>
    </li>
  );
}

export default function Agreements() {
  const { address } = useAccount();
  const { data, isLoading, error } = useAgreements();
  const mine = (data ?? []).filter((a) => roleOf(a, address));
  const others = (data ?? []).filter((a) => !roleOf(a, address)).sort((x, y) => Number(openToAll(y)) - Number(openToAll(x)));

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(1.5rem,8vw,3.4rem)] leading-none font-extrabold text-peach uppercase">Agreements</h1>
            <p className="mt-3 max-w-[56ch] text-sm text-paper/70">
              Every agreement on the escrow. Without a role in one, you see what everyone sees: the parties, the tokens and one bit. The ones marked &quot;No
              wallet needed&quot; have a public demo auditor, so anyone can decrypt them.
            </p>
          </div>
          <Link href="/app/new" className="cx-btn cx-btn-solid">
            New agreement
          </Link>
        </div>

        <Link href="/app/live" className="leaf mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-peach/50 px-5 py-4 transition-colors hover:border-peach">
          <span className="text-sm text-paper/85">
            <span className="font-display mr-3 font-bold tracking-[0.08em] text-peach uppercase">Live run</span>
            Be the lender and the borrower: your browser makes both wallets and signs a fresh loan. No wallet extension.
          </span>
          <span className="text-[11px] tracking-[0.14em] text-peach uppercase">About four minutes</span>
        </Link>

        {isLoading && (
          <ul className="mt-8 grid gap-2">
            {[0, 1, 2].map((i) => (
              <li key={i} className="skeleton h-[72px]" />
            ))}
          </ul>
        )}
        {error && <p className="mt-8 text-coral">Could not read the escrow: {String(error)}</p>}

        {data && address && (
          <section className="mt-8">
            <h2 className="mb-3 font-mono text-[11px] tracking-[0.2em] text-dim uppercase">Yours</h2>
            {mine.length ? (
              <ul className="grid gap-2">
                {mine.map((a) => (
                  <Row key={a.id.toString()} a={a} role={roleOf(a, address)} />
                ))}
              </ul>
            ) : (
              <div className="leaf flex items-center gap-4 px-5 py-6 text-sm text-paper/70">
                <Numeral n={0} className="text-dim" />
                <span>
                  This wallet is not party to any agreement yet. <Link href="/app/new" className="text-peach underline underline-offset-4">Open one</Link>{" "}
                  as the lender, or ask a lender to name your address as borrower.
                </span>
              </div>
            )}
          </section>
        )}

        {data && (
          <section className="mt-10">
            <h2 className="mb-3 font-mono text-[11px] tracking-[0.2em] text-dim uppercase">{address ? "Others" : "All"}</h2>
            {others.length ? (
              <ul className="grid gap-2">
                {others.map((a) => (
                  <Row key={a.id.toString()} a={a} role={null} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-dim">None.</p>
            )}
          </section>
        )}
      </div>

      <aside className="grid content-start gap-4">
        {address ? (
          <WalletPrep key={address ?? "no-wallet"} />
        ) : (
          <div className="leaf p-5 text-sm text-paper/75">Connect a wallet on BSC testnet to open agreements and read your own.</div>
        )}
        <p className="text-xs text-dim">
          Need tBNB for gas?{" "}
          <a href="https://www.bnbchain.org/en/testnet-faucet" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-paper">
            BNB Chain testnet faucet
          </a>
          .
        </p>
      </aside>
    </div>
  );
}
