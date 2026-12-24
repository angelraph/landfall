import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SITE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/site-footer";
import { NetworkProvider, NetworkScope } from "@/components/network-gate";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Landfall: one invoice, every chain, no memo",
    template: "%s · Landfall",
  },
  description:
    "Landfall turns an invoice into an on-chain object that any chain can pay. USDC from Base, Ethereum, Arbitrum or any Stellar wallet lands on Stellar, reconciles itself and refunds to where it came from.",
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: "Landfall: one invoice, every chain, no memo",
    description: "Settled, reconciled and refundable on Stellar.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A1F44",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-dvh overflow-x-hidden">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <NetworkProvider>
          <SiteHeader />
          <main id="main">
            <NetworkScope>{children}</NetworkScope>
          </main>
          <SiteFooter />
        </NetworkProvider>
      </body>
    </html>
  );
}
