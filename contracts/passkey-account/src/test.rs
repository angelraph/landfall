extern crate std;

use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use soroban_sdk::{vec, Bytes, BytesN, Env, IntoVal};
use std::{format, string::String};

use crate::{base64url, Assertion, Error, PasskeyAccount};

fn key(seed: u8) -> SigningKey {
    SigningKey::from_slice(&[seed; 32]).unwrap()
}

fn public(e: &Env, k: &SigningKey) -> BytesN<65> {
    let point = k.verifying_key().to_encoded_point(false);
    BytesN::from_array(e, point.as_bytes().try_into().unwrap())
}

fn client_data(kind: &str, payload: &[u8; 32]) -> String {
    let bytes = base64url(payload);
    let challenge = std::str::from_utf8(&bytes).unwrap();
    format!("{{\"type\":\"{kind}\",\"challenge\":\"{challenge}\",\"origin\":\"https://landfall-tau.vercel.app\",\"crossOrigin\":false}}")
}

/// What a device would return after the person confirms.
fn assertion(e: &Env, k: &SigningKey, client: &str, flags: u8) -> Assertion {
    let mut auth_data = std::vec![7u8; 32];
    auth_data.push(flags);
    auth_data.extend([0, 0, 0, 1]);
    let client = Bytes::from_slice(e, client.as_bytes());
    let mut signed = Bytes::from_slice(e, &auth_data);
    signed.extend_from_array(&e.crypto().sha256(&client).to_array());
    let digest = e.crypto().sha256(&signed).to_array();
    let sig: Signature = k.sign_prehash(&digest).unwrap();
    let sig = sig.normalize_s().unwrap_or(sig);
    Assertion {
        authenticator_data: Bytes::from_slice(e, &auth_data),
        client_data: client,
        signature: BytesN::from_array(e, &sig.to_bytes().into()),
    }
}

/// Runs `__check_auth` the way the network does. `Ok` means the account approved.
fn check(e: &Env, owner: &SigningKey, payload: [u8; 32], a: Assertion) -> Result<(), Option<Error>> {
    let account = e.register(PasskeyAccount, (public(e, owner),));
    e.try_invoke_contract_check_auth::<Error>(
        &account,
        &BytesN::from_array(e, &payload),
        a.into_val(e),
        &vec![e],
    )
    .map_err(|r| r.ok())
}

const PAYLOAD: [u8; 32] = [0xA5; 32];

#[test]
fn base64url_matches_known_values() {
    assert_eq!(&base64url(&[0; 32]), &[b'A'; 43]);
    assert_eq!(&base64url(&[0xff; 32])[..42], &[b'_'; 42]);
    assert_eq!(base64url(&[0xff; 32])[42], b'8');
    let mut n = [0u8; 32];
    for (i, b) in n.iter_mut().enumerate() {
        *b = i as u8;
    }
    assert_eq!(
        std::str::from_utf8(&base64url(&n)).unwrap(),
        "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"
    );
}

#[test]
fn the_owners_passkey_approves() {
    let e = Env::default();
    let a = assertion(&e, &key(1), &client_data("webauthn.get", &PAYLOAD), 0x05);
    assert_eq!(check(&e, &key(1), PAYLOAD, a), Ok(()));
}

#[test]
fn extra_flags_from_synced_passkeys_are_fine() {
    let e = Env::default();
    let a = assertion(&e, &key(1), &client_data("webauthn.get", &PAYLOAD), 0x1d);
    assert_eq!(check(&e, &key(1), PAYLOAD, a), Ok(()));
}

#[test]
fn another_passkey_is_refused() {
    let e = Env::default();
    let a = assertion(&e, &key(2), &client_data("webauthn.get", &PAYLOAD), 0x05);
    assert!(check(&e, &key(1), PAYLOAD, a).is_err());
}

#[test]
fn an_approval_cannot_be_reused_for_something_else() {
    let e = Env::default();
    let a = assertion(&e, &key(1), &client_data("webauthn.get", &[1; 32]), 0x05);
    assert_eq!(
        check(&e, &key(1), PAYLOAD, a),
        Err(Some(Error::WrongChallenge))
    );
}

#[test]
fn creating_a_passkey_is_not_an_approval() {
    let e = Env::default();
    let a = assertion(&e, &key(1), &client_data("webauthn.create", &PAYLOAD), 0x05);
    assert_eq!(
        check(&e, &key(1), PAYLOAD, a),
        Err(Some(Error::WrongChallenge))
    );
}

#[test]
fn a_challenge_hidden_later_in_the_client_data_is_refused() {
    let e = Env::default();
    let real = client_data("webauthn.get", &PAYLOAD);
    let sneaky = format!("{{\"origin\":\"x\",{}", &real[1..]);
    let a = assertion(&e, &key(1), &sneaky, 0x05);
    assert_eq!(
        check(&e, &key(1), PAYLOAD, a),
        Err(Some(Error::WrongChallenge))
    );
}

#[test]
fn a_person_must_be_present_and_verified() {
    let e = Env::default();
    for flags in [0x00, 0x01, 0x04] {
        let a = assertion(&e, &key(1), &client_data("webauthn.get", &PAYLOAD), flags);
        assert_eq!(
            check(&e, &key(1), PAYLOAD, a),
            Err(Some(Error::NotVerified))
        );
    }
}

#[test]
fn short_or_empty_data_is_refused_without_a_crash() {
    let e = Env::default();
    let mut a = assertion(&e, &key(1), &client_data("webauthn.get", &PAYLOAD), 0x05);
    a.client_data = Bytes::new(&e);
    assert_eq!(
        check(&e, &key(1), PAYLOAD, a.clone()),
        Err(Some(Error::WrongChallenge))
    );
    let mut a = assertion(&e, &key(1), &client_data("webauthn.get", &PAYLOAD), 0x05);
    a.authenticator_data = Bytes::new(&e);
    assert_eq!(
        check(&e, &key(1), PAYLOAD, a),
        Err(Some(Error::NotVerified))
    );
}