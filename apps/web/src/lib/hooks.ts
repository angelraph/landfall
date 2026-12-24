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
export function setActiveNetwork(id: NetworkId) {
  net = NETWORKS[id];
}
/** Adds ?net= to an invoice link, so a copied mainnet link opens on mainnet. */
export function withNetwork(href: string): string {
  return net.id === DEFAULT_NETWORK ? href : `${href}${href.includes("?") ? "&" : "?"}net=${net.id}`;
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

export function useContract(refreshMs = 20000): Load<ContractSnapshot> {
  const [s, setS] = useState<Load<ContractSnapshot>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    const run = () =>
      readContract(net)
        .then((d) => alive && setS({ data: d, error: null, loading: false }))
        .catch((e) => alive && setS((p) => ({ ...p, error: String(e?.message ?? e), loading: false })));
    run();
    const t = setInterval(run, refreshMs);
    return () => {
      alive = false;
      clearInterval(t);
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
