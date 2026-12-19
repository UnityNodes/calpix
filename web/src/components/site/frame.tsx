import { CheckIcon, MinusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Numeral } from "@/components/glyphs";
import { ADDR, EXPLORER } from "@/lib/config";
import { MATRIX, ROLES } from "@/lib/proof";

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

export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-30 border-b border-white/5 bg-ink/55 backdrop-blur-md">
      <div className="mx-auto flex max-w-[90rem] items-center justify-between px-6 py-4 md:px-12">
        <Brand />
        <nav className="flex items-center gap-6 text-sm">
          <a
            href="#access"
            className="hidden text-paper/70 hover:text-paper sm:inline"
          >
            Who sees what
          </a>
          <a
            href="#for"
            className="hidden text-paper/70 hover:text-paper sm:inline"
          >
            Who it is for
          </a>
          <a
            href="https://github.com/UnityNodes/calpix"
            target="_blank"
            rel="noreferrer"
            className="hidden text-paper/70 hover:text-paper sm:inline"
          >
            Code
          </a>
          <Link href="/app" className="cx-btn cx-btn-solid h-10">
            Open app
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteSections() {
  return (
    <>
      <section
        id="access"
        className="relative z-10 mx-auto max-w-6xl px-6 py-24"
      >
        <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">
          Who sees what
        </h2>
        <p className="mt-3 max-w-[60ch] text-paper/75">
          Read access is written into the contract. The auditor gets it only
          after the borrower accepts them, and loses it on the date in the
          agreement.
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
                        <CheckIcon
                          size={18}
                          weight="bold"
                          className={i === 3 ? "text-coral" : "text-tide"}
                          aria-label="yes"
                        />
                      ) : (
                        <span
                          className="sealed text-[13px]"
                          aria-label="encrypted"
                        >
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

      <section id="for" className="border-t border-crease">
        <div className="mx-auto grid max-w-6xl gap-px px-6 py-24 md:grid-cols-[1fr_2fr]">
          <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">
            Who it is for
          </h2>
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
          <h2 className="font-display text-xl font-bold tracking-wide uppercase md:text-2xl">
            What the contract enforces
          </h2>
          <ul className="mt-10 grid gap-x-12 gap-y-6 text-paper/85 md:grid-cols-2">
            {[
              "Principal is paid out only if collateral covers the opening ratio, checked on encrypted values.",
              "Margin call when the ratio falls under the call line, then a cure window set in the terms.",
              "Below the liquidation line there is no window: the loan is liquidatable at once, and it is rechecked at the moment of seizure.",
              "Seizure is the debt plus the penalty at the feed price, capped at the collateral. The rest goes back.",
              "A top-up of zero cannot cancel a check. A result stays until it is settled or expires, and a fresh check after a real top-up restores the loan.",
              "The borrower accepts a hash of the exact terms: tokens, price feed, sealed lines, fee and auditor. Nothing can be swapped in between.",
              "The fee is sealed and added to the debt at the draw. After the term, unpaid debt counts as short whatever the price.",
              "A check is read by the parties first. Only an answer that moves the status is made public, and prices older than the age set in the terms are refused.",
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
            <a
              href="https://www.zama.org"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-paper"
            >
              Zama Protocol
            </a>
            . Testnet tokens only. Code and privacy model on{" "}
            <a
              href="https://github.com/UnityNodes/calpix"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-paper"
            >
              GitHub
            </a>
            .
          </p>
          <a
            href={`${EXPLORER}/address/${ADDR.escrow}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[12px] hover:text-paper"
          >
            {ADDR.escrow}
          </a>
        </div>
      </footer>
    </>
  );
}
