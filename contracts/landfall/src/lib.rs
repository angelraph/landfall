//! # Landfall
//!
//! One invoice, every chain, no memo. A Landfall contract holds a business's
//! receivables. Each invoice can be paid three ways and reconciles itself:
//!
//! 1. **From another chain** (`settle_cctp`): the payer burns USDC with Circle
//!    CCTP, naming this contract as `mintRecipient` and `destinationCaller` and
//!    putting the invoice id in the hook. Anyone may submit the attested
//!    message; this contract receives the mint itself and credits the invoice
//!    in the same transaction. No trusted matcher.
//! 2. **From any Stellar wallet or exchange** (`attribute`): the payer sends a
//!    plain transfer to the invoice's muxed contract address (`W…`, CAP-84,
//!    id = invoice id). A transfer does not invoke the contract, so the owner or
//!    an operator attributes it from the `to_muxed_id` in the transfer event.
//!    Attribution can only move money from the unassigned pool, at most once
//!    per external reference.
//! 3. **Directly** (`pay`): a connected Stellar wallet pays in one call.
//!
//! Money in the contract is always in one of three buckets:
//! `available` (applied to invoices, withdrawable by the owner),
//! `held` (overpayments awaiting refund) and `unassigned`
//! (everything else: `balance − available − held`).
#![no_std]

mod cctp;
mod types;

#[cfg(test)]
mod mocks;
#[cfg(test)]
mod test;

pub use cctp::{encode_hook, parse_hook, Hook};
pub use types::*;

use soroban_sdk::{
    address_payload::AddressPayload, contract, contractimpl, panic_with_error, token, Address,
    Bytes, BytesN, Env, MuxedAddress,
};

/// Ledgers to keep persistent entries alive for (~30 days at 5s ledgers).
const TTL_EXTEND_TO: u32 = 518_400;
const TTL_THRESHOLD: u32 = 518_400 - 17_280;
/// CCTP moves 6-decimal amounts; Stellar USDC has 7. Burns must be multiples of 10.
const CCTP_UNIT: i128 = 10;
/// Standard (finalized) CCTP transfer.
const FINALITY_STANDARD: u32 = 2000;

mod client {
    use soroban_sdk::{contractclient, Address, Bytes, BytesN, Env};

    #[allow(dead_code)]
    #[contractclient(name = "MessageTransmitterClient")]
    pub trait MessageTransmitter {
        fn receive_message(env: Env, caller: Address, message: Bytes, attestation: Bytes) -> bool;
    }

    #[allow(dead_code)]
    #[contractclient(name = "TokenMessengerMinterClient")]
    pub trait TokenMessengerMinter {
        #[allow(clippy::too_many_arguments)]
        fn deposit_for_burn(
            env: Env,
            caller: Address,
            amount: i128,
            destination_domain: u32,
            mint_recipient: BytesN<32>,
            burn_token: Address,
            destination_caller: BytesN<32>,
            max_fee: i128,
            min_finality_threshold: u32,
        );
    }
}
pub use client::{MessageTransmitterClient, TokenMessengerMinterClient};

#[contract]
pub struct Landfall;

// ---------- internal helpers ----------

fn config(e: &Env) -> Config {
    e.storage().instance().get(&DataKey::Config).unwrap()
}

fn totals(e: &Env) -> Totals {
    e.storage()
        .instance()
        .get(&DataKey::Totals)
        .unwrap_or(Totals {
            available: 0,
            held: 0,
        })
}

fn set_totals(e: &Env, t: &Totals) {
    e.storage().instance().set(&DataKey::Totals, t);
}

fn bump_instance(e: &Env) {
    e.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_invoice(e: &Env, id: u64) -> Option<Invoice> {
    let key = DataKey::Invoice(id);
    let inv: Option<Invoice> = e.storage().persistent().get(&key);
    if inv.is_some() {
        e.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
    inv
}

fn invoice_or_err(e: &Env, id: u64) -> Invoice {
    load_invoice(e, id).unwrap_or_else(|| panic_with_error!(e, Error::InvoiceNotFound))
}

fn save_invoice(e: &Env, id: u64, inv: &Invoice) {
    let key = DataKey::Invoice(id);
    e.storage().persistent().set(&key, inv);
    e.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn token_client(e: &Env) -> token::Client<'_> {
    token::Client::new(e, &config(e).token)
}

fn self_payload(e: &Env) -> BytesN<32> {
    match e.current_contract_address().to_payload() {
        Some(AddressPayload::ContractIdHash(h)) => h,
        _ => panic_with_error!(e, Error::MalformedMessage),
    }
}

fn address_payload(e: &Env, a: &Address) -> BytesN<32> {
    match a.to_payload() {
        Some(AddressPayload::ContractIdHash(h)) => h,
        Some(AddressPayload::AccountIdPublicKeyEd25519(k)) => k,
        None => BytesN::from_array(e, &[0u8; 32]),
    }
}

/// Requires `by` to authorize and to be the owner or the operator.
fn require_manager(e: &Env, by: &Address) {
    by.require_auth();
    if *by == config(e).owner {
        return;
    }
    let op: Option<Address> = e.storage().instance().get(&DataKey::Operator);
    if op.as_ref() != Some(by) {
        panic_with_error!(e, Error::NotAuthorized);
    }
}

fn unassigned_amount(e: &Env) -> i128 {
    let t = totals(e);
    let bal = token_client(e).balance(&e.current_contract_address());
    let free = bal - t.available - t.held;
    if free > 0 {
        free
    } else {
        0
    }
}

fn status_for(inv: &Invoice) -> Status {
    if inv.status == Status::Void {
        Status::Void
    } else if inv.surplus > 0 {
        Status::Overpaid
    } else if inv.applied >= inv.amount {
        Status::Paid
    } else if inv.applied > 0 {
        Status::Partial
    } else {
        Status::Open
    }
}

/// Applies `amount` of already-received money to invoice `id`.
/// The caller has checked that the invoice exists and is not void.
fn credit(e: &Env, id: u64, mut inv: Invoice, amount: i128, source: Source, reference: BytesN<32>) {
    let remaining = inv.amount - inv.applied;
    let applied = if amount < remaining {
        amount
    } else {
        remaining
    };
    let surplus = amount - applied;
    inv.received += amount;
    inv.applied += applied;
    inv.surplus += surplus;
    inv.status = status_for(&inv);
    save_invoice(e, id, &inv);

    let mut t = totals(e);
    t.available += applied;
    t.held += surplus;
    set_totals(e, &t);

    PaymentCredited {
        id,
        source,
        amount,
        applied,
        surplus,
        status: inv.status,
        reference,
    }
    .publish(e);
}

fn take_surplus(e: &Env, id: u64, mut inv: Invoice, amount: i128) {
    inv.surplus -= amount;
    inv.refunded += amount;
    inv.status = status_for(&inv);
    save_invoice(e, id, &inv);
    let mut t = totals(e);
    t.held -= amount;
    set_totals(e, &t);
}

#[contractimpl]
impl Landfall {
    /// Deploys a receivables contract for one business.
    ///
    /// `token` is the USDC Stellar Asset Contract; `transmitter` and
    /// `token_messenger` are Circle's CCTP contracts on this network;
    /// `local_domain` is Stellar's CCTP domain (27).
    pub fn __constructor(
        e: Env,
        owner: Address,
        token: Address,
        transmitter: Address,
        token_messenger: Address,
        local_domain: u32,
    ) {
        e.storage().instance().set(
            &DataKey::Config,
            &Config {
                owner,
                token,
                transmitter,
                token_messenger,
                local_domain,
            },
        );
        e.storage().instance().set(&DataKey::NextId, &1u64);
        set_totals(
            &e,
            &Totals {
                available: 0,
                held: 0,
            },
        );
        bump_instance(&e);
    }

    // ----- invoices -----

    /// Issues an invoice. Its W address is this contract muxed with the returned id.
    pub fn create_invoice(e: Env, amount: i128, due: u64, reference: BytesN<32>) -> u64 {
        config(&e).owner.require_auth();
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let id: u64 = e.storage().instance().get(&DataKey::NextId).unwrap();
        e.storage().instance().set(&DataKey::NextId, &(id + 1));
        let inv = Invoice {
            amount,
            received: 0,
            applied: 0,
            surplus: 0,
            refunded: 0,
            due,
            reference: reference.clone(),
            status: Status::Open,
            has_refund_route: false,
            refund_domain: 0,
            refund_to: BytesN::from_array(&e, &[0u8; 32]),
            created_at: e.ledger().timestamp(),
        };
        save_invoice(&e, id, &inv);
        bump_instance(&e);
        InvoiceCreated {
            id,
            amount,
            due,
            reference,
        }
        .publish(&e);
        id
    }

    /// Cancels an invoice that has received nothing.
    pub fn void_invoice(e: Env, id: u64) {
        config(&e).owner.require_auth();
        let mut inv = invoice_or_err(&e, id);
        if inv.received > 0 {
            panic_with_error!(&e, Error::InvoiceHasPayments);
        }
        inv.status = Status::Void;
        save_invoice(&e, id, &inv);
        InvoiceVoided { id }.publish(&e);
    }

    // ----- payment paths -----

    /// Pays an open invoice from a connected Stellar wallet.
    pub fn pay(e: Env, from: Address, id: u64, amount: i128) {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let inv = invoice_or_err(&e, id);
        if !matches!(inv.status, Status::Open | Status::Partial) {
            panic_with_error!(&e, Error::InvoiceNotPayable);
        }
        token_client(&e).transfer(
            &from,
            MuxedAddress::from(e.current_contract_address()),
            &amount,
        );
        let reference = address_payload(&e, &from);
        credit(&e, id, inv, amount, Source::Direct, reference);
        bump_instance(&e);
    }

    /// Receives a Circle CCTP message addressed to this contract and credits
    /// the invoice named in its hook. Anyone may call it.
    ///
    /// The mint is always accepted: if the hook is missing or names an unknown
    /// or void invoice, the money stays in the unassigned pool instead of the
    /// message being rejected (a rejected message would strand the funds).
    /// Returns the credited invoice id, if any.
    pub fn settle_cctp(e: Env, message: Bytes, attestation: Bytes) -> Option<u64> {
        let cfg = config(&e);
        let m = cctp::parse_message(&e, &message)
            .unwrap_or_else(|| panic_with_error!(&e, Error::MalformedMessage));
        if m.destination_domain != cfg.local_domain {
            panic_with_error!(&e, Error::WrongDestinationDomain);
        }
        let me = self_payload(&e);
        if m.destination_caller != me {
            panic_with_error!(&e, Error::WrongDestinationCaller);
        }
        if m.mint_recipient != me {
            panic_with_error!(&e, Error::WrongMintRecipient);
        }

        let tok = token_client(&e);
        let this = e.current_contract_address();
        let before = tok.balance(&this);
        let ok = MessageTransmitterClient::new(&e, &cfg.transmitter).receive_message(
            &this,
            &message,
            &attestation,
        );
        if !ok {
            panic_with_error!(&e, Error::MessageRejected);
        }
        let minted = tok.balance(&this) - before;
        if minted <= 0 {
            panic_with_error!(&e, Error::NothingMinted);
        }

        let target = cctp::parse_hook(&e, &m.hook).and_then(|h| {
            load_invoice(&e, h.invoice_id)
                .filter(|inv| inv.status != Status::Void)
                .map(|inv| (h, inv))
        });

        let credited_to = match target {
            Some((hook, mut inv)) => {
                if !inv.has_refund_route {
                    if let Some((domain, recipient)) = hook.refund {
                        inv.has_refund_route = true;
                        inv.refund_domain = domain;
                        inv.refund_to = recipient;
                    }
                }
                credit(
                    &e,
                    hook.invoice_id,
                    inv,
                    minted,
                    Source::Cctp,
                    m.nonce.clone(),
                );
                Some(hook.invoice_id)
            }
            None => None,
        };

        CctpSettled {
            nonce: m.nonce,
            source_domain: m.source_domain,
            message_sender: m.message_sender,
            minted,
            invoice: credited_to,
        }
        .publish(&e);
        bump_instance(&e);
        credited_to
    }

    /// Credits `amount` from the unassigned pool to invoice `id`.
    ///
    /// Used for transfers to the invoice's W address (the relayer reads
    /// `to_muxed_id` from the transfer event) and for manually matching a
    /// transfer that arrived without an id. `reference` identifies the external
    /// payment (e.g. sha256 of tx hash and event index); each reference can be
    /// attributed once.
    pub fn attribute(e: Env, by: Address, id: u64, amount: i128, reference: BytesN<32>) {
        require_manager(&e, &by);
        if amount <= 0 {
            panic_with_error!(&e, Error::InvalidAmount);
        }
        let seen = DataKey::Seen(reference.clone());
        if e.storage().persistent().has(&seen) {
            panic_with_error!(&e, Error::AlreadyAttributed);
        }
        if amount > unassigned_amount(&e) {
            panic_with_error!(&e, Error::ExceedsUnassigned);
        }
        let inv = invoice_or_err(&e, id);
        if inv.status == Status::Void {
            panic_with_error!(&e, Error::InvoiceNotPayable);
        }
        e.storage().persistent().set(&seen, &id);
        e.storage()
            .persistent()
            .extend_ttl(&seen, TTL_THRESHOLD, TTL_EXTEND_TO);
        credit(&e, id, inv, amount, Source::Attributed, reference);
        bump_instance(&e);
    }

    // ----- refunds -----

    /// Returns an invoice's surplus to the chain it came from, over CCTP, to
    /// the refund route the payer put in the hook. Burns the largest amount
    /// CCTP can carry (a multiple of 10 units); any 7th-decimal dust stays as
    /// surplus. Returns the amount burned.
    pub fn refund_cctp(e: Env, by: Address, id: u64, max_fee: i128) -> i128 {
        require_manager(&e, &by);
        let cfg = config(&e);
        let inv = invoice_or_err(&e, id);
        if !inv.has_refund_route {
            panic_with_error!(&e, Error::NoRefundRoute);
        }
        let (domain, recipient) = (inv.refund_domain, inv.refund_to.clone());
        let amount = inv.surplus - inv.surplus % CCTP_UNIT;
        if amount <= 0 || max_fee < 0 || max_fee >= amount {
            panic_with_error!(&e, Error::NoSurplus);
        }
        take_surplus(&e, id, inv, amount);

        let this = e.current_contract_address();
        token_client(&e).approve(
            &this,
            &cfg.token_messenger,
            &amount,
            &(e.ledger().sequence() + 100),
        );
        TokenMessengerMinterClient::new(&e, &cfg.token_messenger).deposit_for_burn(
            &this,
            &amount,
            &domain,
            &recipient,
            &cfg.token,
            &BytesN::from_array(&e, &[0u8; 32]),
            &max_fee,
            &FINALITY_STANDARD,
        );
        SurplusRefunded {
            id,
            amount,
            domain: Some(domain),
            recipient,
        }
        .publish(&e);
        bump_instance(&e);
        amount
    }

    /// Returns up to the invoice's surplus to a Stellar address (G, M, C or W).
    pub fn refund_stellar(e: Env, by: Address, id: u64, to: MuxedAddress, amount: i128) {
        require_manager(&e, &by);
        let inv = invoice_or_err(&e, id);
        if amount <= 0 || amount > inv.surplus {
            panic_with_error!(&e, Error::NoSurplus);
        }
        take_surplus(&e, id, inv, amount);
        token_client(&e).transfer(&e.current_contract_address(), &to, &amount);
        SurplusRefunded {
            id,
            amount,
            domain: None,
            recipient: address_payload(&e, &to.address()),
        }
        .publish(&e);
        bump_instance(&e);
    }

    // ----- owner -----

    /// Moves settled money out. Only `available` can leave this way: surplus
    /// stays for refunds and unassigned money stays until it is matched.
    pub fn withdraw(e: Env, to: MuxedAddress, amount: i128) {
        config(&e).owner.require_auth();
        let mut t = totals(&e);
        if amount <= 0 || amount > t.available {
            panic_with_error!(&e, Error::ExceedsAvailable);
        }
        t.available -= amount;
        set_totals(&e, &t);
        token_client(&e).transfer(&e.current_contract_address(), &to, &amount);
        Withdrawn {
            to: to.address(),
            amount,
        }
        .publish(&e);
        bump_instance(&e);
    }

    /// Sets or clears the operator: a delegated signer (e.g. the relayer or a
    /// clerk) that may attribute payments and issue refunds, but cannot create
    /// invoices or withdraw.
    pub fn set_operator(e: Env, operator: Option<Address>) {
        config(&e).owner.require_auth();
        match &operator {
            Some(op) => e.storage().instance().set(&DataKey::Operator, op),
            None => e.storage().instance().remove(&DataKey::Operator),
        }
        OperatorSet { operator }.publish(&e);
    }

    /// Hands ownership to a new address (e.g. a passkey smart account). Both
    /// the current and the new owner must sign.
    pub fn set_owner(e: Env, new_owner: Address) {
        let mut cfg = config(&e);
        cfg.owner.require_auth();
        new_owner.require_auth();
        cfg.owner = new_owner;
        e.storage().instance().set(&DataKey::Config, &cfg);
    }

    // ----- views -----

    pub fn invoice(e: Env, id: u64) -> Invoice {
        invoice_or_err(&e, id)
    }

    pub fn config(e: Env) -> Config {
        config(&e)
    }

    pub fn operator(e: Env) -> Option<Address> {
        e.storage().instance().get(&DataKey::Operator)
    }

    pub fn totals(e: Env) -> Totals {
        totals(&e)
    }

    /// Money in the contract that belongs to no invoice yet.
    pub fn unassigned(e: Env) -> i128 {
        unassigned_amount(&e)
    }

    /// The id the next invoice will get.
    pub fn next_id(e: Env) -> u64 {
        e.storage().instance().get(&DataKey::NextId).unwrap()
    }

    /// Whether an external payment reference was already attributed.
    pub fn is_attributed(e: Env, reference: BytesN<32>) -> bool {
        e.storage().persistent().has(&DataKey::Seen(reference))
    }
}
