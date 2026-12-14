//! Test doubles for Circle's CCTP contracts on Stellar. They implement the same
//! function signatures as the deployed contracts (checked against the
//! on-chain interfaces of MessageTransmitter and TokenMessengerMinter) and the
//! checks Landfall depends on: caller authorization, destination-caller match,
//! nonce replay protection, 6→7 decimal minting and the allowance-based burn.
//! Only unit tests use them; the deployed contract talks to Circle's real ones.

use soroban_sdk::{
    address_payload::AddressPayload, contract, contractimpl, contracttype, token, Address, Bytes,
    BytesN, Env,
};

use crate::cctp;

#[contracttype]
enum MockKey {
    Token,
    Used(BytesN<32>),
    LastBurn,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Burn {
    pub caller: Address,
    pub amount: i128,
    pub destination_domain: u32,
    pub mint_recipient: BytesN<32>,
    pub destination_caller: BytesN<32>,
    pub max_fee: i128,
    pub min_finality_threshold: u32,
}

fn read_u128_tail(m: &Bytes, at: u32) -> i128 {
    // CCTP encodes amounts as uint256; test amounts fit in the low 16 bytes.
    let mut buf = [0u8; 16];
    m.slice(at + 16..at + 32).copy_into_slice(&mut buf);
    u128::from_be_bytes(buf) as i128
}

#[contract]
pub struct MockTransmitter;

#[contractimpl]
impl MockTransmitter {
    pub fn __constructor(e: Env, token: Address) {
        e.storage().instance().set(&MockKey::Token, &token);
    }

    pub fn receive_message(e: Env, caller: Address, message: Bytes, attestation: Bytes) -> bool {
        caller.require_auth();
        if attestation != Bytes::from_slice(&e, b"valid") {
            panic!("invalid attestation");
        }
        let m = cctp::parse_message(&e, &message).expect("malformed");
        let caller_payload = match caller.to_payload() {
            Some(AddressPayload::ContractIdHash(h)) => h,
            Some(AddressPayload::AccountIdPublicKeyEd25519(k)) => k,
            None => panic!("caller"),
        };
        if m.destination_caller != BytesN::from_array(&e, &[0u8; 32])
            && m.destination_caller != caller_payload
        {
            panic!("invalid destination caller");
        }
        let used = MockKey::Used(m.nonce.clone());
        if e.storage().persistent().has(&used) {
            panic!("nonce already used");
        }
        e.storage().persistent().set(&used, &true);

        let body = cctp::HEADER_LEN;
        let amount = read_u128_tail(&message, body + 68);
        let fee = read_u128_tail(&message, body + 164);
        let minted = (amount - fee) * 10;
        let token: Address = e.storage().instance().get(&MockKey::Token).unwrap();
        let recipient =
            Address::from_payload(&e, AddressPayload::ContractIdHash(m.mint_recipient.clone()));
        token::StellarAssetClient::new(&e, &token).mint(&recipient, &minted);
        true
    }
}

#[contract]
pub struct MockTokenMessenger;

#[contractimpl]
impl MockTokenMessenger {
    pub fn __constructor(e: Env, token: Address) {
        e.storage().instance().set(&MockKey::Token, &token);
    }

    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn(
        e: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
    ) {
        caller.require_auth();
        let token: Address = e.storage().instance().get(&MockKey::Token).unwrap();
        assert_eq!(token, burn_token);
        assert_eq!(amount % 10, 0, "burn amount must be a multiple of 10");
        let this = e.current_contract_address();
        let t = token::Client::new(&e, &token);
        t.transfer_from(&this, &caller, &this, &amount);
        t.burn(&this, &amount);
        e.storage().instance().set(
            &MockKey::LastBurn,
            &Burn {
                caller,
                amount,
                destination_domain,
                mint_recipient,
                destination_caller,
                max_fee,
                min_finality_threshold,
            },
        );
    }

    pub fn last_burn(e: Env) -> Option<Burn> {
        e.storage().instance().get(&MockKey::LastBurn)
    }
}
