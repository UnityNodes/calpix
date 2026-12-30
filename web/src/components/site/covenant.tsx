import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { EXPLORER } from "@/lib/config";
import { COVENANT } from "@/lib/proof";

const WHY = [
  { way: "In public", result: "The sum is easy, but the borrower has to show its whole book to everyone." },
  { way: "A custodian or a TEE", result: "Someone adds up the loans, and has to be trusted with all of them." },
  { way: "A zero-knowledge proof", result: "Lender A does not know loan B, and a borrower over the cap can refuse to prove anything." },
  { way: "Zama FHE", result: "Lender A asks the contract. Neither the borrower nor lender B has to agree or be online.", ours: true },
];

export function Covenant() {
  return (
    <section id="cap" className="relative z-10 scroll-mt-16 border-t border-crease">
      <div className="mx-auto max-w-[90rem] px-6 py-24 md:px-12 md:py-32">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:items-end">
          <h2 className="font-display min-w-0 text-[clamp(1.5rem,4.2vw,3.6rem)] leading-[0.95] font-extrabold uppercase">
            Two lenders,
            <br />
            <span className="text-peach">one answer</span>
          </h2>
          <p className="max-w-[52ch] text-paper/70">
            A lender can cap everything the borrower owes in Calpix, to all
            lenders together. It learns one bit, whether the total is over the cap, and never
            how much anyone else lent. The escrow adds up the
            loans without anyone reading them, itself included. Run on
            BSC testnet, {COVENANT.date}, agreements{" "}
            {COVENANT.agreements.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                <Link
                  href={`/app/a/${id}`}
                  className="text-peach underline-offset-4 hover:underline"
                >
                  #{id}
                </Link>
              </span>
            ))}
            .{" "}
            <Link href="/app/live/cap" className="text-peach underline-offset-4 hover:underline">
              Run it yourself, no wallet
            </Link>
            .
          </p>
        </div>

        <figure className="mt-14 grid gap-4 border-l-2 border-coral pl-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-12 md:pl-8">
          <blockquote className="font-mono text-[13px] leading-relaxed text-paper/85 md:text-sm">
            &ldquo;{COVENANT.precedent.quote}&rdquo;
          </blockquote>
          <figcaption className="grid content-start gap-3 text-sm text-paper/70">
            <span className="text-xs tracking-[0.2em] text-dim uppercase">
              {COVENANT.precedent.who}
            </span>
            <span>{COVENANT.precedent.after}</span>
            <a
              href={COVENANT.precedent.url}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs text-dim hover:text-peach"
            >
              {COVENANT.precedent.source}
              <ArrowUpRightIcon
                size={12}
                aria-hidden
                className="ml-1 inline align-[-1px]"
              />
            </a>
          </figcaption>
        </figure>

        <ol className="mt-14 border-t border-crease">
          {COVENANT.steps.map((step, i) => (
            <li
              key={step.title}
              className="grid gap-4 border-b border-crease py-7 md:grid-cols-[5rem_17rem_1fr_1fr] md:gap-8"
            >
              <span className="font-display text-4xl leading-none font-extrabold text-crease">
                0{i + 1}
              </span>
              <div>
                <h3
                  className={`font-display text-base leading-tight font-bold uppercase ${step.alert ? "text-coral" : "text-peach"}`}
                >
                  {step.title}
                </h3>
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                  {step.txs.map((t) => (
                    <a
                      key={t.hash}
                      href={`${EXPLORER}/tx/${t.hash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-paper"
                    >
                      {t.label} {t.hash.slice(0, 8)}
                      <ArrowUpRightIcon size={10} />
                    </a>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">
                  Lender A learns
                </p>
                <p className="mt-2 text-paper/85">{step.lenderLearns}</p>
              </div>
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">
                  Only the borrower knows
                </p>
                <p
                  className={`mt-2 font-mono text-[14px] ${step.alert ? "text-coral" : "text-tide"}`}
                >
                  {step.borrowerKnows}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-16 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12">
          <h3 className="font-display text-xl leading-tight font-bold uppercase md:text-2xl">
            Why the cap
            <br />
            needs FHE
          </h3>
          <dl>
            {WHY.map((row) => (
              <div
                key={row.way}
                className={`grid gap-1 border-l-2 py-3 pl-5 md:grid-cols-[14rem_1fr] md:gap-6 ${row.ours ? "border-peach" : "border-crease"}`}
              >
                <dt className={`font-semibold ${row.ours ? "text-peach" : "text-paper/90"}`}>{row.way}</dt>
                <dd className="max-w-[56ch] text-paper/75">{row.result}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
