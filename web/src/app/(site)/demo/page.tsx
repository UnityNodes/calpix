import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import { DitherGlyph, type Tone } from "@/components/bit/glyph";
import { DemoPlayer } from "@/components/site/demo-player";
import { SiteFooter, SiteHeader } from "@/components/site/frame";
import { EXPLORER } from "@/lib/config";
import { DEMO_VIDEO, clock } from "@/lib/demo";
import { RUN } from "@/lib/proof";
import pkg from "../../../../package.json";

const TITLE = "Calpix demo: one loan from sealed terms to liquidation";
const DESCRIPTION = `A ${clock(DEMO_VIDEO.seconds)} video with chapters and captions. A real loan on BSC testnet, encrypted with Zama FHE, and four things to try without a wallet.`;
const POSTER = { url: DEMO_VIDEO.poster, width: 1280, height: 720, alt: "A glass safe with the price $510 inside, under the words Your loan has a kill price" };

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/demo" },
  openGraph: { type: "website", url: "/demo", siteName: "Calpix", title: TITLE, description: DESCRIPTION, images: [POSTER] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [POSTER] },
};

const version = (name: keyof typeof pkg.dependencies) => pkg.dependencies[name].replace(/^\D+/, "");

const STACK = ["BSC testnet, chain 97", `Zama FHE, SDK ${version("@zama-fhe/sdk")}`, `Next.js ${version("next")}`, `viem ${version("viem")}`];

const DOORS: Array<{ href: string; glyph: string; tone: Tone; title: string; body: string; time: string }> = [
  {
    href: `/app/a/${RUN.agreement}`,
    glyph: `#${RUN.agreement}`,
    tone: "tide",
    title: "Decrypt a liquidated loan",
    body: `Agreement #${RUN.agreement} went through a margin call to liquidation. Press the demo auditor button and Zama's KMS opens its real ciphertexts for you.`,
    time: "Under a minute",
  },
  {
    href: "/app/leak",
    glyph: "510",
    tone: "coral",
    title: "Attack a loan yourself",
    body: "Walk the price down over the same loan twice. In public, its call price is known from the first block. On Calpix you get only a ceiling until the margin call.",
    time: "Under a minute",
  },
  {
    href: "/app/live/cap",
    glyph: "2",
    tone: "tide",
    title: "Check a borrower's other debt",
    body: "Be two lenders and a borrower. Lender A learns that the total is over its cap, and never sees lender B's loan.",
    time: "About five minutes",
  },
  {
    href: "/app/live",
    glyph: "1",
    tone: "peach",
    title: "Be the lender and the borrower",
    body: "Your browser makes both keys and signs a new loan on BSC testnet, through to a repayment or a liquidation.",
    time: "About four minutes",
  },
];

export default function Demo() {
  return (
    <main>
      <SiteHeader />
      <section className="mx-auto max-w-[90rem] px-6 pt-26 pb-20 md:px-12 md:pt-28 md:pb-28">
        <div className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-end lg:gap-10">
          <h1 className="font-display min-w-0 text-[clamp(1.6rem,3.1vw,2.9rem)] leading-none font-extrabold uppercase">
            One sealed loan,
            <br />
            <span className="text-peach">start to liquidation</span>
          </h1>
          <div>
            <p className="max-w-[52ch] text-paper/75">
              The live loan in the video is agreement #{DEMO_VIDEO.agreement} on the{" "}
              <a
                href={`${EXPLORER}/address/${DEMO_VIDEO.escrow}`}
                target="_blank"
                rel="noreferrer"
                className="text-peach underline-offset-4 hover:underline"
              >
                previous escrow version
              </a>
              , recorded in one run on BSC testnet. Waiting is sped up, and the speed is marked on screen.{" "}
              <Link href={`/app/a/${RUN.agreement}`} className="text-peach underline-offset-4 hover:underline">
                Agreement #{RUN.agreement}
              </Link>{" "}
              takes a loan through the same steps on the current one.
            </p>
            <p className="mt-3 font-mono text-[11px] leading-relaxed text-dim">{STACK.join(" · ")}</p>
          </div>
        </div>
        <DemoPlayer />
      </section>

      <section className="border-t border-crease">
        <div className="mx-auto max-w-[90rem] px-6 py-20 md:px-12 md:py-28">
          <h2 className="font-display text-[clamp(1.4rem,3vw,2.4rem)] leading-none font-extrabold uppercase">Now try it, no wallet</h2>
          <ul className="mt-10 border-t border-crease">
            {DOORS.map((d) => (
              <li key={d.href} className="border-b border-crease">
                <Link
                  href={d.href}
                  className="group grid grid-cols-[5rem_1fr] items-center gap-x-5 gap-y-3 py-7 transition-colors hover:bg-leaf md:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.4fr)_10rem] md:gap-x-8 md:px-4"
                >
                  <DitherGlyph text={d.glyph} tone={d.tone} cell={3} className="h-14 w-full md:h-20" label={d.glyph} />
                  <h3 className="font-display text-base leading-tight font-bold uppercase md:text-lg">{d.title}</h3>
                  <p className="col-span-2 max-w-[60ch] text-paper/75 md:col-span-1">{d.body}</p>
                  <span className="col-span-2 inline-flex items-center gap-2 text-sm text-peach md:col-span-1 md:justify-self-end">
                    {d.time} <ArrowRightIcon size={15} weight="bold" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
