#![no_std]
//! Opens passkey accounts. An account's address depends only on the passkey's id, so a person who
//! signs in on another device with the same synced passkey finds the same account, with no database.
//!
//! No owner, no fee, no upgrade path. Anyone may open an account for any passkey: only the passkey
//! can use it. A caller must check `public_key` on the account before relying on a new one, because
//! someone who learned the id first could have opened that address with a different key.

use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, Address, BytesN, ContractExecutable, Env,
};

#[contracttype]
enum DataKey {
    AccountWasm,
}

#[contractevent(topics = ["passkey_account_opened"], data_format = "single-value")]
pub struct PasskeyAccountOpened {
    #[topic]
    pub credential: BytesN<32>,
    pub account: Address,
}

const DAY_IN_LEDGERS: u32 = 17_280;

#[contract]
pub struct PasskeyFactory;

#[contractimpl]
impl PasskeyFactory {
    /// `account_wasm` is the hash of the passkey account code.
    pub fn __constructor(e: Env, account_wasm: BytesN<32>) {
        e.storage()
            .instance()
            .set(&DataKey::AccountWasm, &account_wasm);
    }

    /// `credential` is the SHA-256 of the passkey's id. Fails if that account is already open.
    pub fn open(e: Env, credential: BytesN<32>, public_key: BytesN<65>) -> Address {
        let wasm: BytesN<32> = Self::account_wasm(e.clone());
        let account = e
            .deployer()
            .with_current_contract(credential.clone())
            .deploy_contract(ContractExecutable::Wasm(wasm), (public_key,));
        e.storage()
            .instance()
            .extend_ttl(30 * DAY_IN_LEDGERS, 120 * DAY_IN_LEDGERS);
        PasskeyAccountOpened {
            credential,
            account: account.clone(),
        }
        .publish(&e);
        account
    }

    /// The address a passkey's account has, or will have once opened.
    pub fn address_of(e: Env, credential: BytesN<32>) -> Address {
        e.deployer()
            .with_current_contract(credential)
            .deployed_address()
    }

    pub fn account_wasm(e: Env) -> BytesN<32> {
        e.storage().instance().get(&DataKey::AccountWasm).unwrap()
    }
}

#[cfg(test)]
mod test;