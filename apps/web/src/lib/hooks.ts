"use client";

import { useEffect, useState } from "react";
import { DEFAULT_NETWORK, NETWORKS, type NetworkId } from "./config";
import {
  fetchLatestLedger,
  readContract,
  readEvents,
  streamLedgers,
  type ContractEvent,
  type ContractSnapshot,
  type LedgerInfo,
} from "./stellar";

/** The chosen network. A live binding: NetworkProvider sets it, then remounts everything that reads it. */
let net = NETWORKS[DEFAULT_NETWORK];
/** `account` is one business's own Landfall contract; without it, the project's contract on that network. */
export function setActiveNetwork(id: NetworkId, account: string | null = null) {
  // A business's contract has no known deploy ledger: 0 makes event reads start from the oldest the RPC keeps.
  net = account && account !== NETWORKS[id].landfall ? { ...NETWORKS[id], landfall: account, deployLedger: 0 } : NETWORKS[id];
}
/** The business being viewed, or null for the project's own contract. */
export const activeAccount = () => (net.landfall === NETWORKS[net.id].landfall ? null : net.landfall);
/** Adds the network and business to an invoice link, so a copied link opens on the same ones. */
export function withNetwork(href: string): string {
  const q = [activeAccount() ? `m=${activeAccount()}` : "", net.id === DEFAULT_NETWORK ? "" : `net=${net.id}`].filter(Boolean).join("&");
  return q ? `${href}${href.includes("?") ? "&" : "?"}${q}` : href;
}
/** Latest Stellar ledger, live via Horizon SSE with a polling fallback. */
export function useLedger() {
  const [ledger, setLedger] = useState<LedgerInfo | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchLatestLedger(net)
      .then((l) => alive && setLedger(l))
      .catch(() => {});
    const close = streamLedgers(net, (l) => {
      if (!alive) return;
      setLedger((prev) => (prev && prev.sequence >= l.sequence ? prev : l));
      setTick((t) => t + 1);
    });
    const poll = setInterval(() => {
      fetchLatestLedger(net)
        .then((l) => alive && setLedger((prev) => (prev && prev.sequence >= l.sequence ? prev : l)))
        .catch(() => {});
    }, 15000);
    return () => {
      alive = false;
      close();
      clearInterval(poll);
    };
  }, []);
  return { ledger, tick };
}

type Load<T> = { data: T | null; error: string | null; loading: boolean };

const REFRESH = "landfall:refresh";
/** Re-read the contract now, after an action on this page changed it. */
export const refreshContract = () => window.dispatchEvent(new Event(REFRESH));

/** What one part of the page has just read is given to every other part, so a total and its list never disagree. */
const SNAPSHOT = "landfall:snapshot";
type Snapshot = { from: typeof net; data: ContractSnapshot };

export function useContract(refreshMs = 20000): Load<ContractSnapshot> {
  const [s, setS] = useState<Load<ContractSnapshot>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    const from = net;
    const take = (e: Event) => {
      const got = (e as CustomEvent<Snapshot>).detail;
      if (got.from === from) setS({ data: got.data, error: null, loading: false });
    };
    const run = () =>
      readContract(from)
        .then((data) => alive && window.dispatchEvent(new CustomEvent<Snapshot>(SNAPSHOT, { detail: { from, data } })))
        .catch((e) => alive && setS((p) => ({ ...p, error: String(e?.message ?? e), loading: false })));
    window.addEventListener(SNAPSHOT, take);
    run();
    const t = setInterval(run, refreshMs);
    window.addEventListener(REFRESH, run);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener(REFRESH, run);
      window.removeEventListener(SNAPSHOT, take);
    };
  }, [refreshMs]);
  return s;
}

export function useEvents(limit = 25, refreshMs = 20000): Load<ContractEvent[]> {
  const [s, setS] = useState<Load<ContractEvent[]>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    const run = () =>
      readEvents(net, limit)
        .then((d) => alive && setS({ data: d, error: null, loading: false }))
        .catch((e) => alive && setS((p) => ({ ...p, error: String(e?.message ?? e), loading: false })));
    run();
    const t = setInterval(run, refreshMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [limit, refreshMs]);
  return s;
}

/** Reads ?key= from the URL on the client (keeps routes fully static). */
export function useQueryParam(key: string): string | null | undefined {
  const [v, setV] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const read = () => setV(new URLSearchParams(window.location.search).get(key));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [key]);
  return v;
}

export { net as activeNetwork };
