/**
 * Landfall CCTP hook encoding (mirror of contracts/landfall/src/cctp.rs).
 * Hook = "LANDFALL" | version 1 | invoice_id u64 BE [| refund domain u32 BE | refund_to bytes32]
 */

function hex(bytes: Uint8Array) {
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function encodeHook(invoiceId: number, refund?: { domain: number; evmAddress: string }): string {
  const len = refund ? 53 : 17;
  const out = new Uint8Array(len);
  out.set(new TextEncoder().encode("LANDFALL"), 0);
  out[8] = 1;
  new DataView(out.buffer).setBigUint64(9, BigInt(invoiceId));
  if (refund) {
    new DataView(out.buffer).setUint32(17, refund.domain);
    const a = refund.evmAddress.toLowerCase().replace(/^0x/, "");
    if (!/^[0-9a-f]{40}$/.test(a)) throw new Error("invalid EVM address");
    for (let i = 0; i < 20; i++) out[21 + 12 + i] = parseInt(a.slice(i * 2, i * 2 + 2), 16);
  }
  return hex(out);
}

/** 32-byte contract id behind a C address, as CCTP mintRecipient / destinationCaller. */
export function contractBytes32(cAddress: string): string {
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const raw: number[] = [];
  for (const ch of cAddress) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      raw.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return hex(new Uint8Array(raw.slice(1, 33)));
}
