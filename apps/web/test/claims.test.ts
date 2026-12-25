/** Links and codes come from strangers, so what we read out of them is tested. Nothing here uses the network. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { codeIn } from "../src/lib/check";
import { privateWords, wordsMatch } from "../src/lib/invoice-link";
import { MAX_LINES, parseStatement, statementLink, type Shared } from "../src/lib/statement";

const CODE = "c094333a4db4a970a7b0e6e8e969440017c3658cd4e44d16d27b0fd6ed10ab74";
const ACCOUNT = "CDQDZ4RISU3XMMEXQGJPZKHQI2WPDEA7IYJQLWDBX2KNF54OWR5K3BBL";
const hashOf = (link: string) => link.slice(link.indexOf("#"));
const forge = (v: unknown) => `#s=${Buffer.from(JSON.stringify(v)).toString("base64url")}`;

test("finds the payment code in whatever a customer sends", () => {
  for (const text of [CODE, `0x${CODE}`, CODE.toUpperCase(), `https://basescan.org/tx/0x${CODE}`, `https://stellar.expert/explorer/public/tx/${CODE}?x=1`, `I paid, see 0x${CODE}. Thanks`])
    assert.equal(codeIn(text), CODE, text);
});

test("doesn't mistake other things for a payment code", () => {
  for (const text of ["", "I have paid you", `0x${CODE.slice(0, 40)}`, CODE.slice(1), `${CODE}ab`, ACCOUNT]) assert.equal(codeIn(text), null, text);
});

test("a statement survives its link, accents and all", () => {
  const s: Shared = {
    net: "mainnet",
    account: ACCOUNT,
    name: "Zoë & Söhne 建築",
    items: [{ id: 3, words: { from: "Zoë", what: "Logo & site", key: "ab" } }, { id: 1, words: null }],
  };
  assert.deepEqual(parseStatement(hashOf(statementLink(s))), s);
});

test("an invoice listed twice is counted once", () => {
  assert.deepEqual(parseStatement(forge({ n: "mainnet", m: ACCOUNT, b: "x", i: [[1], [1], [2]] }))?.items.map((i) => i.id), [1, 2]);
});

test("broken or hostile statement links are refused or cut down", () => {
  const good = { n: "mainnet", m: ACCOUNT, b: "x", i: [[1]] };
  for (const bad of [{ ...good, n: "othernet" }, { ...good, n: "constructor" }, { ...good, m: "GABC" }, { ...good, i: [] }, { ...good, i: "1" }, { ...good, i: [[-1], [1.5], ["1"]] }, null])
    assert.equal(parseStatement(forge(bad)), null, JSON.stringify(bad));
  for (const h of ["", "#", "#s=", "#s=%%%", "#s=eyJ"]) assert.equal(parseStatement(h), null, h);
  const many = parseStatement(forge({ ...good, b: "n".repeat(999), i: Array.from({ length: 500 }, (_, k) => [k + 1]) }))!;
  assert.equal(many.items.length, MAX_LINES);
  assert.equal(many.name.length, 80);
});

test("words only match the fingerprint they were made with", async () => {
  const w = privateWords("Ada Design Studio", "Logo design");
  const print = createHash("sha256").update(`${w.from}\n${w.what}\n${w.key}`).digest("hex");
  assert.equal(await wordsMatch(w, print), true);
  assert.equal(await wordsMatch({ ...w, what: "Yacht design" }, print), false);
  assert.equal(await wordsMatch({ from: w.from, what: w.what }, print), false);
});
