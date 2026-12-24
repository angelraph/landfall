"use client";

/** Paying from a browser wallet such as MetaMask: one ordinary USDC transfer, approved in the wallet. */
import type { DepotChain } from "./config";

type Provider = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

const word = (hex: string) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");

function explain(e: unknown): Error {
  const err = e as { code?: number; message?: string };
  if (err?.code === 4001) return new Error("You closed the request, so nothing was sent.");
  return new Error(err?.message?.split("\n")[0].slice(0, 180) || "The wallet did not complete the payment.");
}

/** `amount` is in dollars, for example "10.01". `addressFor` gives the deposit address for the payer's own address. */
export async function payFromEvmWallet(chain: DepotChain, amount: string, addressFor: (payer: string) => Promise<string>): Promise<{ hash: string }> {
  const wallet = (window as { ethereum?: Provider }).ethereum;
  if (!wallet) throw new Error("No wallet found in this browser. Copy the amount and address below into your wallet app instead.");
  const [dollars, cents = ""] = amount.split(".");
  const value = BigInt(dollars) * 1_000_000n + BigInt(cents.padEnd(6, "0").slice(0, 6));
  try {
    const [payer] = (await wallet.request({ method: "eth_requestAccounts" })) as string[];
    const chainId = `0x${chain.id.toString(16)}`;
    if ((await wallet.request({ method: "eth_chainId" })) !== chainId) {
      try {
        await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
      } catch (e) {
        if ((e as { code?: number }).code !== 4902) throw e;
        await wallet.request({
          method: "wallet_addEthereumChain",
          params: [{ chainId, chainName: chain.name, rpcUrls: [chain.rpc], blockExplorerUrls: [chain.explorer], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 } }],
        });
      }
    }
    const held = BigInt((await wallet.request({ method: "eth_call", params: [{ to: chain.usdc, data: `0x70a08231${word(payer)}` }, "latest"] })) as string);
    if (held < value) throw new Error(`This wallet has ${(Number(held) / 1e6).toFixed(2)} USDC on ${chain.name}, and the payment needs ${amount}.`);
    const to = await addressFor(payer);
    const data = `0xa9059cbb${word(to)}${word(value.toString(16))}`;
    const hash = (await wallet.request({ method: "eth_sendTransaction", params: [{ from: payer, to: chain.usdc, data }] })) as string;
    return { hash };
  } catch (e) {
    throw explain(e);
  }
}