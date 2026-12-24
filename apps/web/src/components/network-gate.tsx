"use client";

import { usePathname } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_NETWORK, NETWORKS, type NetworkId } from "@/lib/config";
import { setActiveNetwork } from "@/lib/hooks";
import { shortAddr } from "@/lib/strkey";

const KEY = "landfall.network";
const isNetwork = (v: string | null): v is NetworkId => v === "testnet" || v === "mainnet";

const Ctx = createContext<{ id: NetworkId; choose: (id: NetworkId) => void }>({ id: DEFAULT_NETWORK, choose: () => {} });

/**
 * Chooses the network for every live component. Pages are prerendered for testnet; a visitor's choice
 * (?net= in the URL first, then the last one used) is applied after mount by remounting the subtree.
 */
export function NetworkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [id, setId] = useState<NetworkId>(DEFAULT_NETWORK);

  const apply = useCallback((next: NetworkId) => {
    setActiveNetwork(next);
    setId(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }, []);

  useEffect(() => {
    let next = new URLSearchParams(window.location.search).get("net");
    if (!isNetwork(next)) {
      try {
        next = localStorage.getItem(KEY);
      } catch {
        next = null;
      }
    }
    if (isNetwork(next)) apply(next);
  }, [pathname, apply]);

  const choose = useCallback(
    (next: NetworkId) => {
      // Invoice numbers differ between networks, so a chosen invoice doesn't carry over.
      const url = new URL(window.location.href);
      url.searchParams.delete("id");
      if (next === DEFAULT_NETWORK) url.searchParams.delete("net");
      else url.searchParams.set("net", next);
      window.history.replaceState(null, "", url);
      apply(next);
    },
    [apply],
  );

  return <Ctx.Provider value={{ id, choose }}>{children}</Ctx.Provider>;
}

/** Remounts its children when the network changes, so every live read starts again on the new one. */
export function NetworkScope({ children }: { children: ReactNode }) {
  const { id } = useContext(Ctx);
  return (
    <>
      {id === "mainnet" ? (
        <p className="border-b border-amber/30 bg-amber/10 px-5 py-2 text-center text-[12.5px] text-[#7a4d0c]" role="status">
          <strong className="font-medium">Mainnet beta.</strong> Payments settle in live USDC. An independent audit has not been completed, so we recommend modest amounts.
        </p>
      ) : null}
      <Fragment key={id}>{children}</Fragment>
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
  const n = NETWORKS[useContext(Ctx).id];
  if (!n.landfall) return null;
  return (
    <a href={`${n.explorer}/contract/${n.landfall}`} target="_blank" rel="noreferrer" className={className}>
      {short ? shortAddr(n.landfall, 6, 6) : n.landfall} ↗
    </a>
  );
}
