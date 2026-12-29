"use client";

import { usePathname } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { businessFor, myBusinesses, signInWithPasskey } from "@/lib/business";
import { DEFAULT_NETWORK, NETWORKS, type NetworkId } from "@/lib/config";
import { setActiveNetwork } from "@/lib/hooks";
import { passkeysWork } from "@/lib/passkey";
import { shortAddr } from "@/lib/strkey";

const KEY = "landfall.network";
const isNetwork = (v: string | null): v is NetworkId => v === "testnet" || v === "mainnet";

const mineOn = (pathname: string, network: NetworkId) =>
  pathname === "/desk" || pathname === "/check" ? (myBusinesses(network)[0]?.account ?? null) : null;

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
    // Desk opens on the visitor's own business when they have one.
    if (!business && !q.has("net")) business = mineOn(pathname, network);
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
  const choose = useCallback((next: NetworkId) => show(next, mineOn(pathname, next)), [show, pathname]);
  const open = useCallback((business: string | null) => show(id, business), [show, id]);

  return <Ctx.Provider value={{ id, account, choose, open }}>{children}</Ctx.Provider>;
}

/** Shows another business on the chosen network. */
export const useOpenBusiness = () => useContext(Ctx).open;

/** On Desk: which business this is, and the visitor's others. */
export function BusinessSwitch() {
  const { account, id, open } = useContext(Ctx);
  const [mine, setMine] = useState<{ name: string; account: string }[]>([]);
  useEffect(() => setMine(myBusinesses(id)), [account, id]);
  const [canPasskey, setCanPasskey] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setCanPasskey(id === "testnet" && passkeysWork()), [id]);
  const signIn = async () => {
    setErr(null);
    try {
      open((await signInWithPasskey()).account);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const known = !account || businessFor(account);
  const button = canPasskey ? (
    <button type="button" onClick={signIn} className="text-[13px] font-medium text-navy-700 hover:underline">
      Sign in with fingerprint or face
    </button>
  ) : null;
  const problem = err ? (
    <span role="alert" className="max-w-xs text-[12.5px] text-rose">
      {err}
    </span>
  ) : null;
  if (!mine.length && !account)
    return (
      <span className="flex flex-col gap-1 md:items-end">
        {button}
        {problem}
      </span>
    );
  return (
    <span className="flex flex-col gap-2 md:items-end">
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
        <option value="">Landfall&apos;s own {id === "testnet" ? "demo" : "account"}</option>
      </select>
    </label>
    {businessFor(account)?.passkey ? null : button}
    {problem}
    </span>
  );
}
/** Remounts its children when the network changes, so every live read starts again on the new one. */
export function NetworkScope({ children }: { children: ReactNode }) {
  const { id, account } = useContext(Ctx);
  const pathname = usePathname();
  return (
    <>
      {/* /try always uses test money, whatever was chosen before. */}
      {id === "mainnet" && pathname !== "/try" ? (
        <p className="print:hidden border-b border-amber/30 bg-amber/10 px-5 py-2 text-center text-[12.5px] text-[#7a4d0c]" role="status">
          <strong className="font-medium">Live mode.</strong> Payments here use real USDC. Landfall is in beta and its independent security review isn&apos;t done yet, so please keep amounts modest.
        </p>
      ) : null}
      <Fragment key={`${id}:${account}`}>{children}</Fragment>
    </>
  );
}

export function NetworkSwitch({ className = "" }: { className?: string }) {
  const { id, choose } = useContext(Ctx);
  return (
    <div role="group" aria-label="Test mode or live mode" className={`inline-flex rounded-full border border-line bg-white p-0.5 ${className}`}>
      {(["testnet", "mainnet"] as const).map((n) => (
        <button
          key={n}
          type="button"
          aria-label={n === "testnet" ? "Test mode" : "Live mode"}
          aria-pressed={id === n}
          onClick={() => choose(n)}
          className={`whitespace-nowrap rounded-full px-2.5 py-2 text-[12px] font-medium xl:py-1 transition-colors ${
            id === n ? "bg-ink text-white" : "text-slate hover:text-ink"
          }`}
        >
          {n === "testnet" ? "Test" : "Live"}
          <span className="hidden sm:inline"> mode</span>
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
