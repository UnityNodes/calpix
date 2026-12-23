import type { Metadata } from "next";
import { LiveRun } from "@/components/app/live-run";

export const metadata: Metadata = {
  title: "Live run: walk a loan without a wallet",
  description: "Press six buttons and watch a confidential loan go from offer to margin call on BSC testnet, with real transactions and no wallet.",
};

export default function LivePage() {
  return <LiveRun />;
}
