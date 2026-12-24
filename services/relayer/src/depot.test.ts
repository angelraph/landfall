/** The fast deposit-address code must agree with viem's plain CREATE2, and with the address really paid on mainnet. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { encodeAbiParameters, getContractAddress, keccak256, type Hex } from "viem";
import { depotAddress } from "./depot.js";

const FACTORY: Hex = "0xcFAC1b7A0ecc27041D9CFBa572182Bf3D62CBd59";
const code = JSON.parse(readFileSync(new URL("depot-artifact.json", import.meta.url), "utf8")).creationCode as Hex;

function plain(id: bigint, refundTo: Hex): Hex {
  const args = encodeAbiParameters([{ type: "uint64" }, { type: "address" }], [id, refundTo]);
  return getContractAddress({ opcode: "CREATE2", from: FACTORY, salt: keccak256(args), bytecode: (code + args.slice(2)) as Hex });
}

test("invoice 1's address is the one that received 1.10 USDC on Base (docs/EVIDENCE.md)", () => {
  assert.equal(depotAddress(FACTORY, 1n, "0x9Ffe8BF12437D30dC0BB321EE9Ad76b488F664FB"), "0x903B8FeE41e124659567692bCD147050bDe0d30C");
});

test("200 random addresses match, and copies don't disturb each other", () => {
  for (let i = 0; i < 200; i++) {
    const to = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(20))).toString("hex")}` as Hex;
    const id = i ? BigInt(i) * 92_233_720_368_547n : 1n;
    assert.equal(depotAddress(FACTORY, id, to), plain(id, to));
  }
});