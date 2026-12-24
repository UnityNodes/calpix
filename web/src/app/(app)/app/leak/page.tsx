import type { Metadata } from "next";
import { LeakLab } from "@/components/app/leak-lab";

export const metadata: Metadata = {
  title: "Leak Lab: what 31 public margin checks give away",
  description: "Run the same 31 margin checks twice. Published, they pin the liquidation price to within $10. Sealed, as Calpix does it, they tell an observer nothing.",
};

export default function LeakPage() {
  return <LeakLab />;
}
