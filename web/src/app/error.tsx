"use client";

import Link from "next/link";

export default function Failure({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[40rem] flex-col justify-center px-6">
      <p className="font-mono text-[11px] tracking-[0.28em] text-dim uppercase">Calpix</p>
      <h1 className="font-display mt-4 text-[clamp(1.8rem,5vw,3rem)] leading-none font-extrabold text-peach uppercase">This page did not load</h1>
      <p className="mt-5 text-paper/75">Something failed while drawing it. Nothing on the chain changed.</p>
      <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3">
        <button type="button" className="cx-btn cx-btn-solid" onClick={reset}>
          Try again
        </button>
        <Link href="/app" className="cx-btn">
          Open the agreements
        </Link>
      </div>
    </main>
  );
}
