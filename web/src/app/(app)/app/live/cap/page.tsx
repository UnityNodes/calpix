import type { Metadata } from "next";
import { CapRun } from "@/components/app/cap-run";

const TITLE = "Two lenders, one cap: run it without a wallet";
const DESCRIPTION = "Lender A caps what a borrower owes to all lenders together. The borrower takes more from lender B, and A learns one bit: over the cap. Your browser signs it all on BSC testnet.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/app/live/cap" },
};

export default function CapRunPage() {
  return <CapRun />;
}
