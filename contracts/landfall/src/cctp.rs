//! Parsing of Circle CCTP v2 messages and the Landfall hook.
//!
//! Message layout (CCTP v2, all integers big-endian):
//!
//! | field                     | offset | size |
//! |---------------------------|--------|------|
//! | version                   | 0      | 4    |
//! | sourceDomain              | 4      | 4    |
//! | destinationDomain         | 8      | 4    |
//! | nonce                     | 12     | 32   |
//! | sender                    | 44     | 32   |
//! | recipient                 | 76     | 32   |
//! | destinationCaller         | 108    | 32   |
//! | minFinalityThreshold      | 140    | 4    |
//! | finalityThresholdExecuted | 144    | 4    |
//! | messageBody               | 148    | ..   |
//!
//! Burn message body (BurnMessageV2):
//!
//! | field           | offset | size |
//! |-----------------|--------|------|
//! | version         | 0      | 4    |
//! | burnToken       | 4      | 32   |
//! | mintRecipient   | 36     | 32   |
//! | amount          | 68     | 32   |
//! | messageSender   | 100    | 32   |
//! | maxFee          | 132    | 32   |
//! | feeExecuted     | 164    | 32   |
//! | expirationBlock | 196    | 32   |
//! | hookData        | 228    | ..   |
//!
//! Landfall hook (`hookData`):
//!
//! | field         | offset | size | notes                                  |
//! |---------------|--------|------|----------------------------------------|
//! | magic         | 0      | 8    | ASCII `LANDFALL`                       |
//! | version       | 8      | 1    | `1`                                    |
//! | invoice id    | 9      | 8    | u64                                    |
//! | refund domain | 17     | 4    | optional: CCTP domain for refunds      |
//! | refund to     | 21     | 32   | optional: recipient on that domain     |
//!
//! The parser never panics on malformed input: it returns `None`, so a bad
//! hook can never block a message from being received (funds would otherwise
//! be stuck). Unattributable mints stay in the unassigned pool.

use soroban_sdk::{Bytes, BytesN, Env};

pub const HEADER_LEN: u32 = 148;
pub const BODY_HOOK_OFFSET: u32 = 228;
pub const HOOK_MAGIC: &[u8; 8] = b"LANDFALL";
pub const HOOK_VERSION: u8 = 1;
pub const HOOK_MIN_LEN: u32 = 17;
pub const HOOK_WITH_REFUND_LEN: u32 = 53;

/// Fields of a CCTP message that Landfall checks or records.
#[derive(Clone)]
pub struct Message {
    pub source_domain: u32,
    pub destination_domain: u32,
    pub nonce: BytesN<32>,
    pub destination_caller: BytesN<32>,
    pub mint_recipient: BytesN<32>,
    pub message_sender: BytesN<32>,
    pub hook: Bytes,
}

/// The decoded Landfall hook.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Hook {
    pub invoice_id: u64,
    /// `(domain, recipient)` to refund an overpayment to, if the payer gave one.
    pub refund: Option<(u32, BytesN<32>)>,
}

fn read_u32(b: &Bytes, at: u32) -> u32 {
    let mut buf = [0u8; 4];
    b.slice(at..at + 4).copy_into_slice(&mut buf);
    u32::from_be_bytes(buf)
}

fn read_u64(b: &Bytes, at: u32) -> u64 {
    let mut buf = [0u8; 8];
    b.slice(at..at + 8).copy_into_slice(&mut buf);
    u64::from_be_bytes(buf)
}

fn read_b32(e: &Env, b: &Bytes, at: u32) -> BytesN<32> {
    let mut buf = [0u8; 32];
    b.slice(at..at + 32).copy_into_slice(&mut buf);
    BytesN::from_array(e, &buf)
}

/// Parses the fields Landfall needs. Returns `None` if the message is too
/// short to be a CCTP v2 burn message.
pub fn parse_message(e: &Env, m: &Bytes) -> Option<Message> {
    if m.len() < HEADER_LEN + BODY_HOOK_OFFSET {
        return None;
    }
    let body = HEADER_LEN;
    Some(Message {
        source_domain: read_u32(m, 4),
        destination_domain: read_u32(m, 8),
        nonce: read_b32(e, m, 12),
        destination_caller: read_b32(e, m, 108),
        mint_recipient: read_b32(e, m, body + 36),
        message_sender: read_b32(e, m, body + 100),
        hook: m.slice(body + BODY_HOOK_OFFSET..),
    })
}

/// Decodes a Landfall hook. Returns `None` for anything that is not a
/// well-formed v1 Landfall hook.
pub fn parse_hook(e: &Env, h: &Bytes) -> Option<Hook> {
    if h.len() < HOOK_MIN_LEN {
        return None;
    }
    let mut magic = [0u8; 8];
    h.slice(0..8).copy_into_slice(&mut magic);
    if &magic != HOOK_MAGIC || h.get(8) != Some(HOOK_VERSION) {
        return None;
    }
    let invoice_id = read_u64(h, 9);
    let refund = if h.len() >= HOOK_WITH_REFUND_LEN {
        let domain = read_u32(h, 17);
        let to = read_b32(e, h, 21);
        if to == BytesN::from_array(e, &[0u8; 32]) {
            None
        } else {
            Some((domain, to))
        }
    } else {
        None
    };
    Some(Hook { invoice_id, refund })
}

/// Encodes a Landfall hook. Used by tests and mirrored by the TypeScript
/// client in `packages/landfall-js`.
pub fn encode_hook(e: &Env, invoice_id: u64, refund: Option<(u32, BytesN<32>)>) -> Bytes {
    let mut h = Bytes::from_slice(e, HOOK_MAGIC);
    h.push_back(HOOK_VERSION);
    h.extend_from_array(&invoice_id.to_be_bytes());
    if let Some((domain, to)) = refund {
        h.extend_from_array(&domain.to_be_bytes());
        h.extend_from_array(&to.to_array());
    }
    h
}
