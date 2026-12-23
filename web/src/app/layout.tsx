import type { Metadata } from "next";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calpix: sealed collateral terms for bilateral loans",
  description:
    "An escrow on BNB Chain for one lender and one borrower. Amounts, ratios and balances stay encrypted with Zama FHE while the chain enforces margin calls, cure windows and liquidation.",
  metadataBase: new URL("https://calpix.unitynodes.com"),
  alternates: { canonical: "/" },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Calpix",
    title: "Calpix: margin loans the market can't read",
    description:
      "Collateral, debt and the liquidation line stay encrypted with Zama FHE while the contract runs the margin call and the liquidation. Live on BSC testnet.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Calpix: margin loans the market can't read",
    description: "Encrypted collateral, debt and liquidation line on BNB Chain with Zama FHE. The chain learns the status, never an amount.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-ink text-paper">{children}</body>
    </html>
  );
}
