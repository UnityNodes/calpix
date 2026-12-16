import Link from "next/link";
import { Brand } from "@/components/brand";
import { ConnectButton } from "@/components/connect-button";
import { Providers } from "@/components/providers";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Providers>
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-crease">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
            <Brand href="/" />
            <nav className="order-3 flex w-full gap-5 text-sm sm:order-none sm:w-auto">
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
        <div className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 md:py-12">{children}</div>
        <footer className="border-t border-crease px-5 py-5 text-center text-xs text-dim">
          BSC testnet only. Amounts are encrypted with Zama FHE; your wallet signs to read them.
        </footer>
      </div>
    </Providers>
  );
}
