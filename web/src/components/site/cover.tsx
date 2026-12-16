import type { ComponentType } from "react";
import { CallGlyph, CureGlyph, DrawGlyph, Numeral, PactGlyph, PledgeGlyph, SeizeGlyph } from "@/components/glyphs";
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

export function Cover() {
  return (
    <a href="#codex" className="mx-auto grid max-w-6xl grid-cols-3 px-6 md:grid-cols-6" aria-label="Jump to the six steps">
      {LEAVES.map((leaf) => {
        const Glyph = GLYPHS[leaf.key];
        return (
          <div key={leaf.key} className="leaf flex flex-col items-start gap-4 px-4 py-5 transition-colors hover:bg-leaf-2">
            <Numeral n={leaf.n} className="h-4 w-auto text-dim" />
            <Glyph size={36} className={TONE[leaf.tone]} />
            <span className="font-display text-[11px] font-bold tracking-[0.16em] uppercase">{leaf.title}</span>
          </div>
        );
      })}
    </a>
  );
}
