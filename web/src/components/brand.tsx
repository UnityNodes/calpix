import Link from "next/link";
import { Mark } from "./glyphs";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 text-paper" aria-label="Calpix home">
      <Mark size={26} className="text-peach" />
      <span className="font-display text-[15px] font-semibold tracking-[0.14em] uppercase">Calpix</span>
    </Link>
  );
}
