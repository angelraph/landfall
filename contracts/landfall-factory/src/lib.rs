#![no_std]
//! Landfall factory: any business opens its own Landfall contract with one signature.
//!
//! Each business gets a separate contract, so its money is never pooled with anyone else's, and only
//! the business can withdraw it. The factory has no owner, no fee, no upgrade path and no power over
//! the contracts it opens. It also records them, so services can tell a real Landfall account from a
//! look-alike contract.

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, xdr::ToXdr, Address, BytesN, ContractExecutable, Env,
};

/// The one Landfall function the factory calls.
#[contractclient(name = "LandfallClient")]
pub trait LandfallInterface {
    fn set_operator(e: Env, operator: Option<Address>);
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyOpen = 1,
}

/// What every Landfall contract opened here is created with.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Template {
    /// Hash of the Landfall contract code.
    pub wasm_hash: BytesN<32>,
    /// The USDC token contract (Stellar Asset Contract).
    pub token: Address,
    /// Circle CCTP MessageTransmitter on this network.
    pub transmitter: Address,
    /// Circle CCTP TokenMessengerMinter on this network.
    pub token_messenger: Address,
    /// CCTP domain of this network (27 for Stellar).
    pub local_domain: u32,
}

#[contracttype]
enum DataKey {
    Template,
    /// Opened contract → the business that opened it.
    OpenedBy(Address),
}

#[contractevent(topics = ["account_opened"], data_format = "map")]
pub struct AccountOpened {
    #[topic]
    pub owner: Address,
    pub account: Address,
    pub operator: Option<Address>,
}

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND: u32 = 120 * DAY_IN_LEDGERS;

fn template(e: &Env) -> Template {
    e.storage().instance().get(&DataKey::Template).unwrap()
}

fn salt(e: &Env, owner: &Address) -> BytesN<32> {
    e.crypto().sha256(&owner.to_xdr(e)).to_bytes()
}

#[contract]
pub struct LandfallFactory;

#[contractimpl]
impl LandfallFactory {
    pub fn __constructor(e: Env, template: Template) {
        e.storage().instance().set(&DataKey::Template, &template);
    }

    /// Opens `owner`'s Landfall contract and returns its address. One per owner.
    ///
    /// `operator` may credit payments and start refunds, but can never withdraw. The owner can
    /// change or remove it at any time on their own contract. One signature covers both steps.
    pub fn open(e: Env, owner: Address, operator: Option<Address>) -> Address {
        owner.require_auth();
        let t = template(&e);
        let deployer = e.deployer().with_current_contract(salt(&e, &owner));
        let key = DataKey::OpenedBy(deployer.deployed_address());
        if e.storage().persistent().has(&key) {
            panic_with_error!(&e, Error::AlreadyOpen);
        }
        let account = deployer.deploy_contract(
            ContractExecutable::Wasm(t.wasm_hash),
            (
                owner.clone(),
                t.token,
                t.transmitter,
                t.token_messenger,
                t.local_domain,
            ),
        );
        if operator.is_some() {
            LandfallClient::new(&e, &account).set_operator(&operator);
        }
        e.storage().persistent().set(&key, &owner);
        e.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
        e.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        AccountOpened {
            owner,
            account: account.clone(),
            operator,
        }
        .publish(&e);
        account
    }

    /// The address `owner`'s contract has, or will have once opened.
    pub fn address_of(e: Env, owner: Address) -> Address {
        e.deployer()
            .with_current_contract(salt(&e, &owner))
            .deployed_address()
    }

    /// Who opened `account`, or `None` if it was not opened here. The contract's own `config`
    /// names its current owner, which may have changed since.
    pub fn opened_by(e: Env, account: Address) -> Option<Address> {
        e.storage().persistent().get(&DataKey::OpenedBy(account))
    }

    pub fn template(e: Env) -> Template {
        template(&e)
    }
}

#[cfg(test)]
mod test;
