/** Which factory makes an account's deposit addresses decides where a customer's money goes, so it is pinned here. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { NETWORKS, depotFor } from "../src/lib/config";

const FIRST = "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59";
const EVERYONE = "0x36c4a8354eBf85da3E212BCd071E5fcd34e3876c";
const OTHER = "CAIPV4PN5N5IRYGMV3EP5ADDFBYCLBQ2QB3I3ABXLIXDFPOMRSH4YHWY";
const main = NETWORKS.mainnet;

test("the project's own mainnet account keeps its first factory, so old invoices keep their addresses", () => {
  assert.deepEqual(depotFor(main, main.landfall!), { factory: FIRST, perAccount: false });
});

test("no other mainnet business ever gets an address that pays the project's own account", () => {
  assert.deepEqual(depotFor(main, OTHER), { factory: EVERYONE, perAccount: true });
  // The site shows another business by swapping `landfall`: the choice must not follow the swap.
  assert.deepEqual(depotFor({ ...main, landfall: OTHER }, OTHER), { factory: EVERYONE, perAccount: true });
});

test("on testnet one factory serves every business, ours included", () => {
  const net = NETWORKS.testnet;
  for (const account of [net.landfall!, OTHER]) assert.deepEqual(depotFor(net, account), { factory: EVERYONE, perAccount: true });
});
