import Link from "next/link";
import { BitField } from "@/components/bit/field";
import { Brand } from "@/components/brand";
import { ConnectButton } from "@/components/connect-button";
import { Providers } from "@/components/providers";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Providers>
      <BitField />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <header className="relative z-20 border-b border-crease bg-ink/80 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
            <Brand href="/" />
            <nav className="order-3 flex w-full gap-5 text-sm sm:order-none sm:w-auto">
              <Link href="/app/live" className="text-peach hover:text-paper">
                Live run
              </Link>
              <Link href="/app/leak" className="text-dim hover:text-paper">
                Leak Lab
              </Link>
              <Link href="/app" className="text-dim hover:text-paper">
                Agreements
              </Link>
              <Link href="/app/new" className="text-dim hover:text-paper">
                New agreement
              </Link>
            </nav>
            <ConnectButton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 md:py-12">{children}</main>
        <footer className="border-t border-crease bg-ink/80 px-5 py-5 text-center font-mono text-[11px] text-dim">
          BSC testnet only. Amounts are encrypted with Zama FHE; your wallet signs to read them.
        </footer>
      </div>
    </Providers>
  );
}
