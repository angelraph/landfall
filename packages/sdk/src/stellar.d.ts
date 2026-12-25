/**
 * The part of the kit that talks to Stellar. Needs @stellar/stellar-sdk.
 * An `owner` is a Keypair: the business's own key, which should stay on your server.
 */
import { Keypair } from "@stellar/stellar-sdk";
export type Network = import("./index.js").Network;
export type InvoiceEvent = import("./events.js").InvoiceEvent;
/** A new test account with test XLM for fees. Testnet only. */
export declare function createTestOwner(): Promise<Keypair>;
/**
 * Open a business: its own Landfall contract, which only `owner` can withdraw from. On mainnet `owner` pays the network
 * in real XLM, and the contracts have not had an independent review yet, so keep amounts modest there.
 * @param {Keypair} owner @param {{ network?: Network }} [options] @returns {Promise<{ contract: string, tx: string }>}
 */
export declare function openBusiness(owner: Keypair, { network }?: {
    network?: Network;
}): Promise<{
    contract: string;
    tx: string;
}>;
/**
 * Create an invoice. `amount` is in units (see toUnits). Give either `words`, or a 32-byte `reference` of your own.
 * @param {Keypair} owner @param {string} contract
 * @param {{ amount: bigint, due?: Date, words?: import("./index.js").Words, reference?: Uint8Array, network?: Network }} invoice
 * @returns {Promise<{ id: number, tx: string }>}
 */
export declare function createInvoice(owner: Keypair, contract: string, { amount, due, words, reference, network }: {
    amount: bigint;
    due?: Date;
    words?: import("./index.js").Words;
    reference?: Uint8Array;
    network?: Network;
}): Promise<{
    id: number;
    tx: string;
}>;
/**
 * The invoice as the chain has it. Check this before you hand anything over: `settled` means it is fully paid.
 * @param {string} contract @param {number} id @param {{ network?: Network }} [options]
 */
export declare function getInvoice(contract: string, id: number, { network }?: {
    network?: Network;
}): Promise<{
    id: number;
    status: "Open" | "Partial" | "Paid" | "Overpaid" | "Void";
    settled: boolean;
    amount: bigint;
    received: bigint;
    applied: bigint;
    surplus: bigint;
    refunded: bigint;
    reference: string;
    due: Date | null;
    canRefundToChain: boolean;
}>;
/**
 * What a business holds: `available` to withdraw, `held` for payers who sent too much, `unassigned` not yet matched.
 * @param {string} contract @param {{ network?: Network }} [options]
 */
export declare function getBalances(contract: string, { network }?: {
    network?: Network;
}): Promise<{
    available: bigint;
    held: bigint;
    unassigned: bigint;
}>;
/** The USDC an account holds. 0 if it has never accepted USDC. @param {string} account @param {{ network?: Network }} [options] */
export declare function usdcBalance(account: string, { network }?: {
    network?: Network;
}): Promise<bigint>;
/**
 * Send an overpayment back to the chain it came from.
 * @param {Keypair} owner @param {string} contract @param {number} id @param {{ network?: Network }} [options]
 */
export declare function refund(owner: Keypair, contract: string, id: number, { network }?: {
    network?: Network;
}): Promise<{
    tx: string;
    amount: bigint;
}>;
/**
 * Let the owner's account hold USDC. Needed once before withdrawing to it; doing it again is harmless.
 * @param {Keypair} owner @param {{ network?: Network }} [options]
 */
export declare function acceptUsdc(owner: Keypair, { network }?: {
    network?: Network;
}): Promise<{
    tx: string;
}>;
/**
 * Take money out, to a Stellar account that accepts USDC.
 * @param {Keypair} owner @param {string} contract @param {{ to: string, amount: bigint, network?: Network }} withdrawal
 */
export declare function withdraw(owner: Keypair, contract: string, { to, amount, network }: {
    to: string;
    amount: bigint;
    network?: Network;
}): Promise<{
    tx: string;
}>;
/**
 * One page of what happened on a contract since `cursor`. Without a cursor it starts about five minutes back.
 * Stellar's public servers keep about seven days; an older cursor is refused, and this starts from the oldest they have.
 * @param {string} contract @param {string | null} [cursor] @param {{ network?: Network }} [options]
 * @returns {Promise<{ events: InvoiceEvent[], cursor: string, more: boolean }>}
 */
export declare function eventsSince(contract: string, cursor?: string | null, { network }?: {
    network?: Network;
}): Promise<{
    events: InvoiceEvent[];
    cursor: string;
    more: boolean;
}>;
/**
 * Watch a contract and hand over each event in order. If `onEvent` throws, the same event is given again, so nothing is
 * lost while your server is down; expect repeats and ignore ids you have seen. Save the cursor to carry on after a restart.
 * @param {string} contract @param {(event: InvoiceEvent) => unknown} onEvent
 * @param {{ network?: Network, cursor?: string | null, pollMs?: number, onCursor?: (cursor: string) => unknown, onProblem?: (e: unknown) => unknown }} [options]
 * @returns {() => void} stop
 */
export declare function watch(contract: string, onEvent: (event: InvoiceEvent) => unknown, { network, cursor, pollMs, onCursor, onProblem }?: {
    network?: Network;
    cursor?: string | null;
    pollMs?: number;
    onCursor?: (cursor: string) => unknown;
    onProblem?: (e: unknown) => unknown;
}): () => void;
