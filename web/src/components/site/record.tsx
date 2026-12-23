"use client";

import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { EXPLORER } from "@/lib/config";
import { LEAVES, RUN } from "@/lib/proof";
import { cipherOf } from "./cipher";

const TONE = { peach: "text-peach", tide: "text-tide", coral: "text-coral" } as const;

export function Record() {
  const [open, setOpen] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  return (
    <section className="mx-auto max-w-[90rem] px-6 py-24 md:px-12 md:py-32">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:items-end">
        <h2 className="font-display min-w-0 text-[clamp(1.5rem,4.2vw,3.6rem)] leading-[0.95] font-extrabold uppercase">
          One loan,
          <br />
          six steps
        </h2>
        <p className="max-w-[52ch] text-paper/70">
          Agreement #{RUN.agreement} on BSC testnet, {RUN.date}. Demo amounts: $10 stands in for a desk-size loan. Each row shows what
          a block explorer sees, and what the lender and borrower decrypt.{" "}
          <Link href={`/app/a/${RUN.agreement}`} className="text-peach underline-offset-4 hover:underline">
            Open this agreement without a wallet
          </Link>
          , or{" "}
          <Link href="/app/live" className="text-peach underline-offset-4 hover:underline">
            run a fresh one yourself
          </Link>
          .
        </p>
      </div>

      <div className="mt-12 inline-grid grid-cols-2 border border-crease font-mono text-[12px] uppercase" role="group" aria-label="Read the loan as">
        {[
          { label: "As a block explorer", value: false },
          { label: "As lender or borrower", value: true },
        ].map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={all === option.value}
            onClick={() => setAll(option.value)}
            className={`px-4 py-3 tracking-[0.08em] ${all === option.value ? "bg-peach text-ink" : "text-paper/70 hover:text-paper"}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <ol className="mt-6 border-t border-crease">
        {LEAVES.map((leaf) => (
          <li
            key={leaf.key}
            className="group grid cursor-pointer gap-4 border-b border-crease py-7 md:grid-cols-[5rem_15rem_1fr_1fr] md:gap-8"
            data-open={all || open === leaf.n}
            onClick={() => setOpen(open === leaf.n ? null : leaf.n)}
          >
            <span className="font-display text-4xl leading-none font-extrabold text-crease transition-colors group-hover:text-paper/30">
              0{leaf.n}
            </span>
            <div>
              <h3 className={`font-display min-w-0 text-[clamp(1.1rem,1.5vw,1.35rem)] leading-none font-bold uppercase ${TONE[leaf.tone]}`}>{leaf.title}</h3>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                {leaf.txs.map((t) => (
                  <a
                    key={t.hash}
                    href={`${EXPLORER}/tx/${t.hash}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-paper"
                  >
                    {t.label} {t.hash.slice(0, 8)}
                    <ArrowUpRightIcon size={10} />
                  </a>
                ))}
              </div>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">Everyone sees</p>
              <p className="mt-2 text-paper/85">{leaf.publicSees}</p>
            </div>
            <div className="relative">
              <p className="font-mono text-[10px] tracking-[0.2em] text-dim uppercase">Parties see</p>
              <div className="relative mt-2">
                <p className="invisible font-mono text-[14px]" aria-hidden="true">
                  {leaf.partiesSee}
                </p>
                <p className="absolute inset-0 overflow-hidden font-mono text-[14px] break-all text-paper/25">
                  0x{cipherOf(leaf.partiesSee, leaf.n * 31).slice(0, 40)}
                </p>
                <p className={`lens-reveal absolute inset-0 bg-ink font-mono text-[14px] ${TONE[leaf.tone]}`}>{leaf.partiesSee}</p>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-paper/55">{leaf.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
