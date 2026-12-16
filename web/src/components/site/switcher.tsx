import Link from "next/link";

const VARIANTS = [
  { href: "/v/lens", label: "A · Lens" },
  { href: "/v/bit", label: "B · One bit" },
];

export function Switcher({ current }: { current: string }) {
  return (
    <nav className="fixed right-4 bottom-4 z-40 flex border border-crease bg-ink/90 font-mono text-[11px] uppercase" aria-label="Design variants">
      {VARIANTS.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          className={`px-3 py-2 tracking-[0.12em] ${v.href === current ? "bg-peach text-ink" : "text-dim hover:text-paper"}`}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}
