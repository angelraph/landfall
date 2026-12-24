"use client";

import { usePathname } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { businessFor, myBusinesses } from "@/lib/business";
import { DEFAULT_NETWORK, NETWORKS, type NetworkId } from "@/lib/config";
import { setActiveNetwork } from "@/lib/hooks";
import { shortAddr } from "@/lib/strkey";

const KEY = "landfall.network";
const isNetwork = (v: string | null): v is NetworkId => v === "testnet" || v === "mainnet";

type Chosen = { id: NetworkId; account: string | null };
const Ctx = createContext<Chosen & { choose: (id: NetworkId) => void; open: (account: string | null) => void }>({
  id: DEFAULT_NETWORK,
  account: null,
  choose: () => {},
  open: () => {},
});

/**
 * Chooses the network, and the business, for every live component. Pages are prerendered for the project's testnet
 * contract; a visitor's choice (?net= and ?m= in the URL first, then the last network used) is applied after mount by
 * remounting the subtree.
 */
export function NetworkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [{ id, account }, setChosen] = useState<Chosen>({ id: DEFAULT_NETWORK, account: null });

  const apply = useCallback((next: NetworkId, business: string | null) => {
    setActiveNetwork(next, business);
    setChosen({ id: next, account: business });
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("m");
    let business = m && /^C[A-Z2-7]{55}$/.test(m) ? m : null;
    let next = q.get("net");
    if (!isNetwork(next)) {
      try {
        next = business ? "testnet" : localStorage.getItem(KEY);
      } catch {
        next = null;
      }
    }
    const network = isNetwork(next) ? next : DEFAULT_NETWORK;
    // Desk opens on the visitor's own trial business when they have one.
    if (!business && !q.has("net") && network === "testnet" && pathname === "/desk") business = myBusinesses()[0]?.account ?? null;
    apply(network, business);
  }, [pathname, apply]);

  const show = useCallback(
    (next: NetworkId, business: string | null) => {
      // Invoice numbers differ between contracts, so a chosen invoice doesn't carry over.
      const url = new URL(window.location.href);
      url.searchParams.delete("id");
      url.searchParams.delete("m");
      url.searchParams.set("net", next);
      if (business) url.searchParams.set("m", business);
      url.hash = "";
      window.history.replaceState(null, "", url);
      apply(next, business);
    },
    [apply],
  );
  const choose = useCallback((next: NetworkId) => show(next, null), [show]);
  const open = useCallback((business: string | null) => show("testnet", business), [show]);

  return <Ctx.Provider value={{ id, account, choose, open }}>{children}</Ctx.Provider>;
}

/** On Desk: which business this is, and the visitor's others. */
export function BusinessSwitch() {
  const { account, id, open } = useContext(Ctx);
  const [mine, setMine] = useState<{ name: string; account: string }[]>([]);
  useEffect(() => setMine(myBusinesses()), [account]);
  if (id !== "testnet" || (!mine.length && !account)) return null;
  const known = !account || businessFor(account);
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-slate">
      Business
      <select
        value={account ?? ""}
        onChange={(e) => open(e.target.value || null)}
        className="h-10 max-w-[240px] rounded-full border border-line bg-white px-4 text-[14px] font-medium text-ink outline-none"
      >
        {mine.map((b) => (
          <option key={b.account} value={b.account}>
            {b.name}
          </option>
        ))}
        {known ? null : <option value={account!}>{shortAddr(account!, 5, 5)}</option>}
        <option value="">Landfall&apos;s own demo</option>
      </select>
    </label>
  );
}
/** Remounts its children when the network changes, so every live read starts again on the new one. */
export function NetworkScope({ children }: { children: ReactNode }) {
  const { id, account } = useContext(Ctx);
  return (
    <>
      {id === "mainnet" ? (
        <p className="border-b border-amber/30 bg-amber/10 px-5 py-2 text-center text-[12.5px] text-[#7a4d0c]" role="status">
          <strong className="font-medium">Mainnet beta.</strong> Payments settle in live USDC. An independent audit has not been completed, so we recommend modest amounts.
        </p>
      ) : null}
      <Fragment key={`${id}:${account}`}>{children}</Fragment>
    </>
  );
}

export function NetworkSwitch({ className = "" }: { className?: string }) {
  const { id, choose } = useContext(Ctx);
  return (
    <div role="group" aria-label="Stellar network" className={`inline-flex rounded-full border border-line bg-white p-0.5 ${className}`}>
      {(["testnet", "mainnet"] as const).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={id === n}
          onClick={() => choose(n)}
          className={`rounded-full px-2.5 py-2 text-[12px] font-medium xl:py-1 transition-colors ${
            id === n ? "bg-ink text-white" : "text-slate hover:text-ink"
          }`}
        >
          {NETWORKS[n].label}
        </button>
      ))}
    </div>
  );
}

export function NetworkLabel({ lower = false }: { lower?: boolean }) {
  const l = NETWORKS[useContext(Ctx).id].label;
  return <>{lower ? l.toLowerCase() : l}</>;
}

/** The Landfall contract on the chosen network, linked to the explorer. */
export function ContractLink({ short = false, className = "" }: { short?: boolean; className?: string }) {
  const { id, account } = useContext(Ctx);
  const n = NETWORKS[id];
  const contract = account ?? n.landfall;
  if (!contract) return null;
  return (
    <a href={`${n.explorer}/contract/${contract}`} target="_blank" rel="noreferrer" className={className}>
      {short ? shortAddr(contract, 6, 6) : contract} ↗
    </a>
  );
}
