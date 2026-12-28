import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { WalletDialog } from "@/components/wallet-dialog";
import { SITE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/site-footer";
import { NetworkProvider, NetworkScope } from "@/components/network-gate";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Landfall: send a link, get paid in dollars, know who paid",
    template: "%s · Landfall",
  },
  description:
    "Send one link and get paid in digital dollars. The right invoice marks itself paid, and extra money can go back to where it came from.",
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: "Landfall: send a link, get paid in dollars, know who paid",
    description: "Invoices that mark themselves paid, wherever the money comes from. Built on Stellar.",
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
          <WalletDialog />
        </NetworkProvider>
      </body>
    </html>
  );
}
