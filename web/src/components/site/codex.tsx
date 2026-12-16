"use client";

import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { CallGlyph, CureGlyph, DrawGlyph, Numeral, PactGlyph, PledgeGlyph, SeizeGlyph } from "@/components/glyphs";
import { EXPLORER } from "@/lib/config";
import { LEAVES, type Leaf } from "@/lib/proof";

const GLYPHS: Record<Leaf["key"], ComponentType<{ size?: number; className?: string }>> = {
  pact: PactGlyph,
  pledge: PledgeGlyph,
  draw: DrawGlyph,
  call: CallGlyph,
  cure: CureGlyph,
  seize: SeizeGlyph,
};

const TONE = { peach: "text-peach", tide: "text-tide", coral: "text-coral" } as const;

const LINES = [
  { at: 143, label: "liquidate", cls: "bg-coral" },
  { at: 153, label: "call", cls: "bg-peach" },
  { at: 174, label: "open", cls: "bg-tide" },
];
const MIN = 130;
const MAX = 190;
const pos = (v: number) => `${((v - MIN) / (MAX - MIN)) * 100}%`;

function Rail({ ratio, tone }: { ratio?: number; tone: Leaf["tone"] }) {
  return (
    <div className="mt-8" aria-label={ratio ? `Collateral ratio ${ratio}%` : "Ratio lines"}>
      <div className="relative h-14">
        <div className="absolute inset-x-0 top-7 h-px bg-crease" />
        {LINES.map((l) => (
          <div key={l.at} className="absolute top-3 h-8" style={{ left: pos(l.at) }}>
            <span className={`block h-8 w-px ${l.cls}`} />
            <span className="absolute top-9 -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-dim">
              {l.at}
            </span>
          </div>
        ))}
        {ratio !== undefined && (
          <div className={`absolute top-0 -translate-x-1/2 ${TONE[tone]}`} style={{ left: pos(ratio) }}>
            <span className="block font-mono text-[11px] font-semibold whitespace-nowrap">{ratio}%</span>
            <span className="mx-auto mt-1 block h-3 w-3 rotate-45 bg-current" />
          </div>
        )}
      </div>
      <p className="mt-6 text-[11px] tracking-[0.14em] text-dim uppercase">
        {ratio !== undefined ? "Ratio, seen only by the parties" : "Sealed lines"}
        <span className="ml-2 normal-case tracking-normal">
          <span className="text-coral">liquidate</span> · <span className="text-peach">call</span> · <span className="text-tide">open</span>
        </span>
      </p>
    </div>
  );
}

function LeafCard({ leaf }: { leaf: Leaf }) {
  const Glyph = GLYPHS[leaf.key];
  return (
    <article className="leaf flex h-full w-full shrink-0 flex-col px-6 py-8 md:w-[min(30rem,80vw)] md:px-9 md:py-8">
      <div className="flex items-start justify-between">
        <Glyph size={52} className={TONE[leaf.tone]} />
        <Numeral n={leaf.n} className="text-dim" />
      </div>
      <h3 className="font-display mt-8 text-2xl font-bold tracking-wide uppercase md:text-3xl">{leaf.title}</h3>
      <p className="mt-4 max-w-[34ch] text-[15px] leading-relaxed text-paper/85">{leaf.body}</p>
      <Rail ratio={leaf.ratio} tone={leaf.tone} />
      <dl className="mt-auto grid gap-4 pt-6 text-sm">
        <div className="border-t border-crease pt-3">
          <dt className="text-[11px] tracking-[0.18em] text-dim uppercase">Everyone sees</dt>
          <dd className="mt-1 text-paper/90">{leaf.publicSees}</dd>
        </div>
        <div className="border-t border-crease pt-3">
          <dt className="text-[11px] tracking-[0.18em] text-dim uppercase">Parties see</dt>
          <dd className={`mt-1 font-mono text-[13px] ${TONE[leaf.tone]}`}>{leaf.partiesSee}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px]">
        {leaf.txs.map((tx) => (
          <a
            key={tx.hash}
            href={`${EXPLORER}/tx/${tx.hash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-dim underline-offset-4 hover:text-peach hover:underline"
          >
            {tx.label} {tx.hash.slice(0, 8)}
            <ArrowUpRightIcon size={12} />
          </a>
        ))}
      </div>
    </article>
  );
}

export function Codex() {
  const outer = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!wide) {
      if (track.current) track.current.style.transform = "";
      return;
    }
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const o = outer.current;
        const t = track.current;
        if (!o || !t) return;
        const rect = o.getBoundingClientRect();
        const travel = o.offsetHeight - window.innerHeight;
        const progress = Math.min(1, Math.max(0, -rect.top / travel));
        const distance = t.scrollWidth - window.innerWidth;
        t.style.transform = `translate3d(${-progress * distance}px,0,0)`;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [wide]);

  return (
    <div ref={outer} style={wide ? { height: `${LEAVES.length * 70}vh` } : undefined}>
      <div className={wide ? "sticky top-0 flex h-dvh items-center overflow-hidden" : ""}>
        <div ref={track} className={wide ? "flex max-h-[86vh] will-change-transform" : "flex flex-col"}>
          <div className="hidden w-[max(1.5rem,calc((100vw-72rem)/2))] shrink-0 md:block" />
          {LEAVES.map((leaf) => (
            <LeafCard key={leaf.key} leaf={leaf} />
          ))}
          <div className="hidden w-[max(1.5rem,calc((100vw-72rem)/2))] shrink-0 md:block" />
        </div>
      </div>
    </div>
  );
}
