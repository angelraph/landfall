extern crate std;

use soroban_sdk::{BytesN, Env};

use crate::{PasskeyFactory, PasskeyFactoryClient};

/// The passkey account code, as built and deployed.
mod account {
    soroban_sdk::contractimport!(file = "testdata/passkey_account.wasm");
}

fn setup<'a>() -> (Env, PasskeyFactoryClient<'a>) {
    let e = Env::default();
    let wasm = e.deployer().upload_contract_wasm(account::WASM);
    let factory = PasskeyFactoryClient::new(&e, &e.register(PasskeyFactory, (wasm,)));
    (e, factory)
}

#[test]
fn opens_at_the_address_worked_out_from_the_passkey() {
    let (e, factory) = setup();
    let id = BytesN::from_array(&e, &[1; 32]);
    let key = BytesN::from_array(&e, &[4; 65]);
    let expected = factory.address_of(&id);
    let opened = factory.open(&id, &key);
    assert_eq!(opened, expected);
    assert_eq!(account::Client::new(&e, &opened).public_key(), key);
}

#[test]
fn different_passkeys_get_different_accounts() {
    let (e, factory) = setup();
    let a = factory.address_of(&BytesN::from_array(&e, &[1; 32]));
    let b = factory.address_of(&BytesN::from_array(&e, &[2; 32]));
    assert_ne!(a, b);
}

#[test]
fn an_open_account_cannot_be_replaced() {
    let (e, factory) = setup();
    let id = BytesN::from_array(&e, &[1; 32]);
    let first = BytesN::from_array(&e, &[4; 65]);
    let account = factory.open(&id, &first);
    assert!(factory
        .try_open(&id, &BytesN::from_array(&e, &[5; 65]))
        .is_err());
    assert_eq!(account::Client::new(&e, &account).public_key(), first);
}