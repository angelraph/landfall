import type { Metadata } from "next";
import { NetworkLive } from "@/components/network-live";
import { Container, PageHero } from "@/components/ui";
import { DEPLOY_TX_TESTNET, NETWORKS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Live network",
  description: "Live Stellar ledgers, RPC health, and every contract address Landfall uses on testnet and mainnet.",
};

const EVIDENCE = [
  ["Contract deployed, wired to Circle CCTP testnet", DEPLOY_TX_TESTNET],
  ["Invoice #3 paid in full with pay()", "96dfed9702de796430ecd259cdd97bc0f3eb61233dd1df1ef1880aa835aa4e6d"],
  ["Invoice #2 part-paid (50 of 120)", "c93634c50d09214212bda556615674d9986f5870a472cc96523a663014006f37"],
  ["Plain USDC transfer to invoice #1's W address (to_muxed_id = 1)", "8aef0fdde7279ec30f5612cad3f20b4bf034a5634374a086dc137b75981cd6a3"],
  ["attribute() credits it; a replay is rejected with error #4", "55e9adc4ded8f332c768dc59b4395eee21b396fd9d5c4b828772de8d17f6569b"],
  ["Base Sepolia: 12 USDC burned to invoice #4 (10 due) with a refund route", "0x4aaf1e499606dc62dbeed0d765561d782e708205d3e316a3ccae0bc9c178cccf"],
  ["settle_cctp: 11.99844 credited, 10 applied, 1.99844 surplus → Overpaid", "cba6c084963eb8065250f0779640e0bc3ae7dd83847dea90c5d9bc24ed3dc022"],
  ["refund_cctp: surplus burned back to the payer on Base → Paid", "045dc72b09b346aab5da774897c7e1b7bd7c01f3a6448e5378e9381065e78d99"],
  ["Base Sepolia: refund minted to the payer (8 → 9.99844 USDC)", "0xc8afacac0319e131b81f6145a4458cad2e1ca369aeabc78223e45826c4d38cf6"],
  ["Relayer, hands-off: W transfer of 70 to invoice #2 attributed → Paid", "c81200d2f4dbfcb28e643afbe0b989e944d6699f8dc860443e1023d26779dad7"],
  ["Relayer, hands-off: 5 USDC Base burn settled into invoice #5", "b693e9720328a5a39677453fea83cef0483a74163b589f6089fffe5eb3f884bd"],
  ["Base Sepolia: DepotFactory deployed (per-invoice deposit addresses)", "0xbb4ed82591078d569054855bda8d380f20d46442ae0a2df83008fec7bb2f9117"],
  ["Base Sepolia: payer sends plain USDC (3) to invoice #6's deposit address", "0xcaac43bc82152c7bbd469b75bc751995ab6feb67a545b995fd59d43d8b9362b0"],
  ["Base Sepolia: relayer flushes the deposit address through CCTP (2 s later)", "0x552fa91992664bef6912a33e65ac661da07ffc44315a789a56f69bb83fb9154a"],
  ["Relayer settles it: invoice #6 Overpaid (2.99961 in, 2.50 due)", "f0a966db7738de79ff0684e3205309ab9f4b28e2002d63132a2f0e6bb9738da4"],
  ["refund_cctp: 0.49961 surplus burned back to the payer's Base address", "8c7f1b2889cafb7d61576fef4c130ce6d49962b91fdbb36f73f8b481a0a7af58"],
  ["Base Sepolia: refund minted to the payer (1.99844 → 2.49805 USDC)", "0xb2be180786da6b999782252b1dc1b90726c2152f3f43fff416c5b132115b9147"],
];

function Addr({ href, children }: { href?: string; children: string }) {
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="break-all font-mono text-[12.5px] text-navy-700 hover:underline">
      {children}
    </a>
  ) : (
    <span className="font-mono text-[12.5px] text-slate">{children}</span>
  );
}

export default function NetworkPage() {
  const t = NETWORKS.testnet;
  const m = NETWORKS.mainnet;
  const rows: [string, string | null, string | null][] = [
    ["Landfall contract", t.landfall, m.landfall],
    ["USDC (Stellar Asset Contract)", t.usdc, m.usdc],
    ["CCTP MessageTransmitter", t.cctp.messageTransmitter, m.cctp.messageTransmitter],
    ["CCTP TokenMessengerMinter", t.cctp.tokenMessengerMinter, m.cctp.tokenMessengerMinter],
    ["CCTP Forwarder (not used by Landfall)", t.cctp.forwarder, m.cctp.forwarder],
  ];
  return (
    <>
      <PageHero eyebrow="Live network" strong="Stellar, right now." muted="Every figure on this page streams from the network." />
      <Container className="mt-12">
        <NetworkLive />
      </Container>

      <Container className="mt-16">
        <h2 className="headline text-[26px] text-ink sm:text-[32px]">Addresses</h2>
        <p className="mt-2 max-w-2xl text-[15px] text-slate">
          Circle&apos;s addresses are copied from Circle&apos;s Stellar contract reference. Stellar is CCTP domain 27 on both networks.
        </p>
        <div className="mt-6 overflow-x-auto rounded-3xl border border-line">
          <table className="w-full min-w-[720px] text-left">
            <thead className="bg-mist text-[12px] uppercase tracking-wider text-slate">
              <tr>
                <th className="px-5 py-3 font-medium">Contract</th>
                <th className="px-5 py-3 font-medium">Testnet</th>
                <th className="px-5 py-3 font-medium">Mainnet</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, a, b]) => (
                <tr key={name} className="border-t border-line align-top">
                  <td className="px-5 py-4 text-[14px] font-medium text-ink">{name}</td>
                  <td className="px-5 py-4">{a ? <Addr href={`${t.explorer}/contract/${a}`}>{a}</Addr> : <Addr>—</Addr>}</td>
                  <td className="px-5 py-4">
                    {b ? <Addr href={`${m.explorer}/contract/${b}`}>{b}</Addr> : <Addr>Deploying after the testnet CCTP proof</Addr>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Container>

      <Container className="mt-16">
        <h2 className="headline text-[26px] text-ink sm:text-[32px]">On-chain evidence</h2>
        <p className="mt-2 max-w-2xl text-[15px] text-slate">Real testnet transactions on Stellar and Base Sepolia, including a full cross-chain round trip. Click any hash to check it yourself.</p>
        <ol className="mt-6 overflow-hidden rounded-3xl border border-line">
          {EVIDENCE.map(([what, hash], i) => (
            <li key={hash} className="flex flex-col gap-1.5 border-t border-line px-5 py-4 first:border-t-0 sm:flex-row sm:items-center sm:gap-6">
              <span className="font-mono text-[12px] text-slate-light">{String(i + 1).padStart(2, "0")}</span>
              <span className="flex-1 text-[14.5px] text-ink">{what}</span>
              <Addr href={hash.startsWith("0x") ? `https://sepolia.basescan.org/tx/${hash}` : `${t.explorer}/tx/${hash}`}>
                {`${hash.startsWith("0x") ? "Base " : ""}${hash.slice(0, 12)}…${hash.slice(-6)}`}
              </Addr>
            </li>
          ))}
        </ol>
      </Container>
    </>
  );
}
