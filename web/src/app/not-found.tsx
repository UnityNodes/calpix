import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[40rem] flex-col justify-center px-6">
      <p className="font-mono text-[11px] tracking-[0.28em] text-dim uppercase">Calpix · 404</p>
      <h1 className="font-display mt-4 text-[clamp(1.8rem,5vw,3rem)] leading-none font-extrabold text-peach uppercase">Nothing at this address</h1>
      <p className="mt-5 text-paper/75">The page you asked for does not exist.</p>
      <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3">
        <Link href="/" className="cx-btn cx-btn-solid">
          Go to the start
        </Link>
        <Link href="/app" className="cx-btn">
          Open the agreements
        </Link>
      </div>
    </main>
  );
}
