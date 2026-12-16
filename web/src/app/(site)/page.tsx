import { ArrowRightIcon, CheckIcon, MinusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Numeral } from "@/components/glyphs";
import { Codex } from "@/components/site/codex";
import { Cover } from "@/components/site/cover";
import { ADDR, EXPLORER } from "@/lib/config";
import { MATRIX, ROLES, RUN } from "@/lib/proof";

const BUYERS = [
  {
    who: "Credit desks",
    what: "Lend stablecoins against BTC or BNB on negotiated terms, and today keep the margin rules in a spreadsheet and a chat.",
  },
  {
    who: "Market makers",
    what: "Borrow against inventory without telling the market their size, their ratios or how close they are to a call.",
  },
  {
    who: "Custodians and auditors",
    what: "Hold or review pledged collateral with read access the borrower granted, which ends on a date both sides agreed.",
  },
];

export default function Home() {
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Brand />
        <nav className="flex items-center gap-6 text-sm">
          <a href="#codex" className="hidden text-dim hover:text-paper sm:inline">
            How it runs
          </a>
          <a href="#access" className="hidden text-dim hover:text-paper sm:inline">
            Who sees what
          </a>
          <Link href="/app" className="cx-btn">
            Open app
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pt-14 pb-14 md:pt-24 md:pb-16">
        <p className="font-mono text-[12px] tracking-[0.2em] text-peach uppercase">Bilateral collateral escrow on BNB Chain</p>
        <h1 className="font-display mt-6 max-w-[16ch] text-[clamp(2.1rem,6.4vw,5rem)] leading-[1.02] font-bold uppercase">
          Margin terms only the two of you can read
        </h1>
        <div className="mt-10 grid gap-10 md:grid-cols-[1.2fr_1fr] md:items-end">
          <p className="max-w-[52ch] text-lg leading-relaxed text-paper/85">
            A lender and a borrower agree on principal, collateral and the ratios that trigger a margin call. Calpix keeps every one
            of those numbers encrypted with Zama FHE, while the contract still calls margin, waits out the cure window and
            liquidates on its own.
          </p>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Link href="/app" className="cx-btn cx-btn-solid">
              Open an agreement
              <ArrowRightIcon size={16} weight="bold" />
            </Link>
            <a href={`${EXPLORER}/address/${ADDR.escrow}`} target="_blank" rel="noreferrer" className="cx-btn">
              Contract on BscScan
            </a>
          </div>
        </div>
      </section>

      <div className="pb-20">
        <Cover />
      </div>

      <section id="codex" className="border-t border-crease">
        <div className="mx-auto max-w-6xl px-6 pt-16 pb-10">
          <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">One agreement, six leaves</h2>
          <p className="mt-3 max-w-[60ch] text-paper/75">
            Agreement #{RUN.agreement} on BSC testnet, run on {RUN.date}. Each leaf links to its transaction, where you can check
            that the amounts are not there.
          </p>
        </div>
        <Codex />
      </section>

      <section id="access" className="mx-auto max-w-6xl px-6 py-24">
        <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">Who sees what</h2>
        <p className="mt-3 max-w-[60ch] text-paper/75">
          Read access is written into the contract. The auditor gets it only after the borrower accepts them, and loses it on the
          date in the agreement.
        </p>
        <div className="mt-10 overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse text-sm">
            <thead>
              <tr className="text-left text-[11px] tracking-[0.16em] text-dim uppercase">
                <th className="py-3 pr-4 font-medium" />
                {ROLES.map((r) => (
                  <th key={r} className="px-3 py-3 font-medium">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.field} className="border-t border-crease">
                  <td className="py-3.5 pr-4 text-paper/90">{row.field}</td>
                  {row.access.map((ok, i) => (
                    <td key={ROLES[i]} className="px-3 py-3.5">
                      {ok ? (
                        <CheckIcon size={18} weight="bold" className={i === 3 ? "text-coral" : "text-tide"} aria-label="yes" />
                      ) : (
                        <span className="sealed text-[13px]" aria-label="encrypted">
                          sealed
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-t border-crease">
        <div className="mx-auto grid max-w-6xl gap-px px-6 py-24 md:grid-cols-[1fr_2fr]">
          <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">Who it is for</h2>
          <ul className="grid gap-8">
            {BUYERS.map((b, i) => (
              <li key={b.who} className="grid grid-cols-[3rem_1fr] gap-4">
                <Numeral n={i + 1} className="mt-1.5 text-peach" />
                <div>
                  <h3 className="font-semibold">{b.who}</h3>
                  <p className="mt-1 max-w-[56ch] text-paper/75">{b.what}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-crease">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">What the contract enforces</h2>
          <ul className="mt-10 grid gap-x-12 gap-y-6 text-paper/85 md:grid-cols-2">
            {[
              "Principal is paid out only if collateral covers the opening ratio, checked on encrypted values.",
              "Margin call when the ratio falls under the call line, then a cure window set in the terms.",
              "Liquidation only after the window, and only if the loan is still short at that moment.",
              "Seizure is the debt plus the penalty at the feed price, capped at the collateral. The rest goes back.",
              "Any balance change cancels a pending check, so a top-up cannot be outrun by a stale result.",
              "Prices older than a day are refused. Each check expires after an hour.",
            ].map((line) => (
              <li key={line} className="flex gap-3">
                <MinusIcon size={18} className="mt-1 shrink-0 text-peach" />
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="border-t border-crease">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 text-sm text-dim md:flex-row md:items-center md:justify-between">
          <Brand />
          <p>
            BSC testnet. Encryption by{" "}
            <a href="https://www.zama.org" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-paper">
              Zama Protocol
            </a>
            . Testnet tokens only.
          </p>
          <a href={`${EXPLORER}/address/${ADDR.escrow}`} target="_blank" rel="noreferrer" className="font-mono text-[12px] hover:text-paper">
            {ADDR.escrow}
          </a>
        </div>
      </footer>
    </main>
  );
}
