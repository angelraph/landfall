#![no_std]
//! Pays a Landfall invoice with an x402 payment, in one transaction.
//!
//! x402 is how software pays for things over HTTP. On Stellar its payer signs one approval: "transfer
//! this much USDC from me to this address". It says nothing about an invoice, and x402 doesn't accept an
//! invoice's own W address. Sent on its own, that transfer would arrive as unassigned money and need a
//! second transaction to credit it. Here the transfer and the credit succeed together or not at all.
//!
//! This contract holds no money, has no owner and keeps no state. It adds no power either: the payer's
//! approval fixes who pays, who is paid and how much, and Landfall itself checks that `by` is the
//! business's operator or owner and that the reference has not been used.

use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, panic_with_error, symbol_short, token,
    Address, BytesN, Env, Map, Symbol, TryFromVal, Val,
};

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The invoice needs less than this, usually because another payment arrived first.
    MoreThanDue = 1,
}

/// The Landfall entry points this contract uses.
#[contractclient(name = "InvoicesClient")]
pub trait Invoices {
    fn attribute(e: Env, by: Address, id: u64, amount: i128, reference: BytesN<32>);
    /// The invoice's fields by name.
    fn invoice(e: Env, id: u64) -> Map<Symbol, Val>;
}

#[contract]
pub struct AgentPay;

#[contractimpl]
impl AgentPay {
    /// Moves `amount` of `token` from `payer` to the Landfall contract `business` and credits it to
    /// invoice `id`. `payer` approves only the transfer. `by` approves this call and the credit.
    /// `reference` identifies the payment: Landfall accepts each one once.
    ///
    /// Refuses more than the invoice still needs, so two payments sent at the same moment are not both taken.
    #[allow(clippy::too_many_arguments)]
    pub fn pay(
        e: Env,
        by: Address,
        payer: Address,
        token: Address,
        business: Address,
        id: u64,
        amount: i128,
        reference: BytesN<32>,
    ) {
        by.require_auth();
        let invoices = InvoicesClient::new(&e, &business);
        let inv = invoices.invoice(&id);
        let field = |name| i128::try_from_val(&e, &inv.get_unchecked(name)).unwrap();
        if amount > field(symbol_short!("amount")) - field(symbol_short!("applied")) {
            panic_with_error!(&e, Error::MoreThanDue);
        }
        token::TokenClient::new(&e, &token).transfer(&payer, &business, &amount);
        invoices.attribute(&by, &id, &amount, &reference);
    }
}

#[cfg(test)]
mod test;
