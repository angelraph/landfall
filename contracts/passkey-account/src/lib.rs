#![no_std]
//! A Stellar account controlled by one passkey: a fingerprint, a face or a device PIN, instead of a
//! secret key someone has to write down.
//!
//! The device keeps the private key and signs a WebAuthn assertion whose challenge is the payload
//! Soroban asks this account to approve. `__check_auth` checks that assertion. There is one key, no
//! recovery, no upgrade path and no other function that changes anything.

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The assertion is not a WebAuthn "get", or was made for a different payload.
    WrongChallenge = 1,
    /// The authenticator did not confirm that a person was present and verified.
    NotVerified = 2,
}

/// What the browser returns from `navigator.credentials.get`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Assertion {
    pub authenticator_data: Bytes,
    pub client_data: Bytes,
    /// r ‖ s, with s in its low form.
    pub signature: BytesN<64>,
}

#[contracttype]
enum DataKey {
    PublicKey,
}

/// WebAuthn fixes the order in which browsers write the client data, so it always starts like this
/// (WebAuthn Level 2, section 5.8.1.1). Checking the exact prefix avoids parsing JSON.
const PREFIX: &[u8] = b"{\"type\":\"webauthn.get\",\"challenge\":\"";
/// 32 bytes in base64url without padding.
const CHALLENGE_LEN: usize = 43;
/// Authenticator data: 32 bytes of site hash, then the flags.
const FLAGS_AT: u32 = 32;
const USER_PRESENT_AND_VERIFIED: u8 = 0b0000_0101;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND: u32 = 120 * DAY_IN_LEDGERS;

/// base64url, without padding, of 32 bytes.
fn base64url(input: &[u8; 32]) -> [u8; CHALLENGE_LEN] {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = [0u8; CHALLENGE_LEN];
    for (i, slot) in out.iter_mut().enumerate() {
        let bit = i * 6;
        let hi = input[bit / 8] as u16;
        let lo = input.get(bit / 8 + 1).copied().unwrap_or(0) as u16;
        let six = (((hi << 8) | lo) >> (10 - bit % 8)) & 0x3f;
        *slot = ALPHABET[six as usize];
    }
    out
}

#[contract]
pub struct PasskeyAccount;

#[contractimpl]
impl PasskeyAccount {
    /// `public_key` is the passkey's P-256 key, uncompressed (0x04 ‖ x ‖ y).
    pub fn __constructor(e: Env, public_key: BytesN<65>) {
        e.storage().instance().set(&DataKey::PublicKey, &public_key);
    }

    pub fn public_key(e: Env) -> BytesN<65> {
        e.storage().instance().get(&DataKey::PublicKey).unwrap()
    }
}

#[contractimpl]
impl CustomAccountInterface for PasskeyAccount {
    type Signature = Assertion;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(
        e: Env,
        payload: Hash<32>,
        assertion: Assertion,
        _contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let mut expected = Bytes::from_slice(&e, PREFIX);
        expected.extend_from_array(&base64url(&payload.to_array()));
        expected.push_back(b'"');
        if assertion.client_data.len() < expected.len()
            || assertion.client_data.slice(..expected.len()) != expected
        {
            return Err(Error::WrongChallenge);
        }

        let flags = assertion.authenticator_data.get(FLAGS_AT).unwrap_or(0);
        if flags & USER_PRESENT_AND_VERIFIED != USER_PRESENT_AND_VERIFIED {
            return Err(Error::NotVerified);
        }

        let mut signed = assertion.authenticator_data;
        signed.extend_from_array(&e.crypto().sha256(&assertion.client_data).to_array());
        e.crypto().secp256r1_verify(
            &Self::public_key(e.clone()),
            &e.crypto().sha256(&signed),
            &assertion.signature,
        );
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        Ok(())
    }
}

#[cfg(test)]
mod test;