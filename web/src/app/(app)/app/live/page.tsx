import type { Metadata } from "next";
import { LiveRun } from "@/components/app/live-run";

export const metadata: Metadata = {
  title: "Live run: walk a loan without a wallet",
  description: "Your browser makes a lender and a borrower wallet, encrypts every amount and signs a confidential loan from offer to margin call on BSC testnet.",
};

export default function LivePage() {
  return <LiveRun />;
}
