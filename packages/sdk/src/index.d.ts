/**
 * Where software pays an invoice with x402. Testnet today. Any standard x402 client for Stellar can pay it.
 * @param {string} contract @param {number} id
 */
export declare const x402Link: (contract: string, id: number) => string;
export type Network = "testnet" | "mainnet";
export type Chain = {
    name: string;
    id: number;
    rpc: string;
    usdc: string;
};
export type NetworkInfo = {
    passphrase: string;
    rpc: string;
    /**
     * Circle's account for USDC on Stellar.
     */
    usdcIssuer: string;
    /**
     * Opens a Landfall contract for any business.
     */
    accountFactory: string;
    /**
     * The hosted service. It can credit payments and return extra money, never withdraw.
     */
    operator: string;
    /**
     * Makes every business's deposit addresses.
     */
    depotFactory: string;
    /**
     * Landfall's own contract, if it has a factory of its own.
     */
    first: {
        contract: string;
        depotFactory: string;
    } | null;
    chains: Chain[];
};
/**
 * The part of the kit that needs nothing installed: addresses to pay to, links to share, and the hosted service that
 * moves a payment along. Works in Node and in browsers.
 */
/** @typedef {"testnet" | "mainnet"} Network */
/** @typedef {{ name: string, id: number, rpc: string, usdc: string }} Chain */
/**
 * @typedef {object} NetworkInfo
 * @property {string} passphrase
 * @property {string} rpc
 * @property {string} usdcIssuer Circle's account for USDC on Stellar.
 * @property {string} accountFactory Opens a Landfall contract for any business.
 * @property {string} operator The hosted service. It can credit payments and return extra money, never withdraw.
 * @property {string} depotFactory Makes every business's deposit addresses.
 * @property {{ contract: string, depotFactory: string } | null} first Landfall's own contract, if it has a factory of its own.
 * @property {Chain[]} chains
 */
/** Every value is a public on-chain address; EVIDENCE.md in the repository has the deployments. */
export declare const NETWORKS: Record<Network, NetworkInfo>;
export declare const SITE = "https://landfall-tau.vercel.app";
/** "12.50" → 125000000n. Stellar USDC has 7 decimals. Throws rather than rounding. @param {string} amount */
export declare function toUnits(amount: string): bigint;
/** 125000000n → "12.5" @param {bigint | string | number} units */
export declare function fromUnits(units: bigint | string | number): string;
/**
 * What to ask a payer on another chain to send for an invoice of `units`, as text: "25.01". Circle keeps a small fee on
 * the way (about 0.013% from Base), so this covers it and rounds up to the next cent. Asking for the exact amount would
 * leave the invoice a hair short. Any extra can be sent back.
 * @param {bigint} units
 */
export declare function amountToSend(units: bigint): string;
/**
 * The invoice's own Stellar address (W…). A plain USDC transfer to it pays that invoice, with no memo.
 * Worked out offline: it is the contract's address with the invoice number inside (CAP-84).
 * @param {string} contract @param {number | bigint} id
 */
export declare function wAddress(contract: string, id: number | bigint): string;
/**
 * The invoice's deposit address on Base or Arbitrum. A plain USDC transfer to it pays that invoice. Read live from the
 * factory, which has the same address on each chain, so the answer is the same on each chain too.
 * `refundTo` is where extra money goes back to; leave it out if the payer is sending from an exchange. Only its shape is
 * checked here, so if someone typed it, check its capitals too (`isAddress` in viem does).
 * @param {string} contract @param {number | bigint} id
 * @param {{ network?: Network, refundTo?: string }} [options]
 */
export declare function depositAddress(contract: string, id: number | bigint, { network, refundTo }?: {
    network?: Network;
    refundTo?: string;
}): Promise<string>;
export type Words = {
    from: string;
    what: string;
    key?: string;
};
/**
 * What the invoice is for. The chain stores only the SHA-256 of these words, and the link carries them after `#`,
 * which browsers never send to a server. Make them with `privateWords`, so nobody can confirm a guess.
 * @typedef {{ from: string, what: string, key?: string }} Words
 */
/**
 * Adds a random key to an invoice's words. Without one, anyone could guess common words and compare hashes with the
 * chain. Keep the result: the link and the check both need the key.
 * @param {{ from: string, what: string }} words @returns {Words}
 */
export declare function privateWords({ from, what }: {
    from: string;
    what: string;
}): Words;
/** The 32-byte reference to create the invoice with. @param {Words} words */
export declare function referenceFor(words: Words): Promise<Uint8Array<ArrayBuffer>>;
/**
 * A page where anyone can pay the invoice.
 * @param {string} contract @param {number | bigint} id @param {{ network?: Network, words?: Words }} [options]
 */
export declare function payLink(contract: string, id: number | bigint, { network, words }?: {
    network?: Network;
    words?: Words;
}): string;
/**
 * Every way to pay one invoice, ready to show. Ask for `amountToSend` at a deposit address, and the exact amount on Stellar.
 * @param {string} contract @param {number | bigint} id
 * @param {{ network?: Network, refundTo?: string, words?: Words }} [options]
 */
export declare function payOptions(contract: string, id: number | bigint, options?: {
    network?: Network;
    refundTo?: string;
    words?: Words;
}): Promise<{
    link: string;
    stellar: {
        asset: string;
        address: string;
    };
    deposit: {
        chain: string;
        chainId: number;
        asset: string;
        token: string;
        address: string;
    }[];
}>;
export type Move = {
    chain: string;
    stage: "moving" | "approved" | "paid";
    amount: string;
    moveTx: string;
    moveUrl: string;
    paidTx?: string;
};
export type Refund = {
    chain: string;
    stage: "moving" | "returned";
    amount: string;
    startTx: string;
    arrivedTx?: string;
    arrivedUrl?: string;
};
export type Progress = {
    status: string;
    amount: string;
    received: string;
    surplus: string;
    refunded: string;
    moves: Move[];
    refunds: Refund[];
    waiting: string[];
};
/**
 * Ask the hosted service to move this invoice's payment forward and say where it is. Safe to call as often as you like.
 * Pass the same `refundTo` you made the deposit address with.
 * @param {string} contract @param {number} id @param {string} [refundTo] @param {{ network?: "testnet" | "mainnet" }} [options] @returns {Promise<Progress>}
 */
export declare const settle: (contract: string, id: number, refundTo?: string, { network }?: {
    network?: "testnet" | "mainnet";
}) => Promise<Progress>;
/**
 * For demos: a test customer pays this invoice (up to 1.00) with real test USDC on Base Sepolia, plus 0.05 extra.
 * @param {string} contract @param {number} id
 * @returns {Promise<{ chain: string, amount: string, from: string, depositAddress: string, tx: string, url: string }>}
 */
export declare const demoCustomerPays: (contract: string, id: number) => Promise<{
    chain: string;
    amount: string;
    from: string;
    depositAddress: string;
    tx: string;
    url: string;
}>;
