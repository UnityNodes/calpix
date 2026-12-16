import type { Metadata } from "next";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calpix: sealed collateral terms for bilateral loans",
  description:
    "An escrow on BNB Chain for one lender and one borrower. Amounts, ratios and balances stay encrypted with Zama FHE while the chain enforces margin calls, cure windows and liquidation.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-ink text-paper">{children}</body>
    </html>
  );
}
