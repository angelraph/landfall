/**
 * Tiny, dependency-free StrKey helpers (base32 + CRC16-XModem), so pages can show
 * invoice W addresses without loading the full Stellar SDK.
 * W = CAP-84 muxed contract address: version byte 22<<3, payload = contract id (32) ‖ u64 id (BE).
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const VERSION = { G: 6 << 3, C: 2 << 3, W: 22 << 3 } as const;

function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str: string): Uint8Array {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of str) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("invalid strkey");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function encode(version: number, payload: Uint8Array): string {
  const data = new Uint8Array(1 + payload.length);
  data[0] = version;
  data.set(payload, 1);
  const c = crc16(data);
  const full = new Uint8Array(data.length + 2);
  full.set(data);
  full[data.length] = c & 0xff;
  full[data.length + 1] = c >> 8;
  return base32Encode(full);
}

function decode(expected: number, key: string): Uint8Array {
  const raw = base32Decode(key);
  if (raw[0] !== expected) throw new Error("wrong strkey type");
  const data = raw.subarray(0, raw.length - 2);
  const c = crc16(data);
  if (raw[raw.length - 2] !== (c & 0xff) || raw[raw.length - 1] !== c >> 8) {
    throw new Error("bad checksum");
  }
  return data.subarray(1);
}

/** Contract C-address → muxed W-address for invoice `id`. */
export function invoiceWAddress(contract: string, id: bigint | number): string {
  const cid = decode(VERSION.C, contract);
  const payload = new Uint8Array(40);
  payload.set(cid, 0);
  new DataView(payload.buffer).setBigUint64(32, BigInt(id));
  return encode(VERSION.W, payload);
}

export function shortAddr(a: string, head = 4, tail = 4): string {
  if (a.length <= head + tail + 1) return a;
  return `${a.slice(0, head)}…${a.slice(-tail)}`;
}
