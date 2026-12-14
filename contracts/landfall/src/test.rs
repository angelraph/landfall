extern crate std;

use soroban_sdk::{
    address_payload::AddressPayload,
    testutils::{Address as _, MuxedAddress as _},
    token, Address, Bytes, BytesN, Env, MuxedAddress,
};

use crate::mocks::{MockTokenMessenger, MockTokenMessengerClient, MockTransmitter};
use crate::{encode_hook, parse_hook, Error, Hook, Landfall, LandfallClient, Status};

const STELLAR_DOMAIN: u32 = 27;
const BASE_DOMAIN: u32 = 6;
const USDC: i128 = 10_000_000; // 1 USDC in 7-decimal units

struct Setup<'a> {
    e: Env,
    owner: Address,
    landfall: LandfallClient<'a>,
    token: token::Client<'a>,
    tmm: MockTokenMessengerClient<'a>,
    landfall_id: Address,
}

fn setup<'a>() -> Setup<'a> {
    let e = Env::default();
    e.mock_all_auths();
    let issuer = Address::generate(&e);
    let sac = e.register_stellar_asset_contract_v2(issuer);
    let token_addr = sac.address();
    let token_admin = token::StellarAssetClient::new(&e, &token_addr);

    let transmitter = e.register(MockTransmitter, (token_addr.clone(),));
    let tmm = e.register(MockTokenMessenger, (token_addr.clone(),));
    // The transmitter mints USDC, as Circle's minter does on Stellar.
    token_admin.set_admin(&transmitter);

    let owner = Address::generate(&e);
    let landfall_id = e.register(
        Landfall,
        (
            owner.clone(),
            token_addr.clone(),
            transmitter.clone(),
            tmm.clone(),
            STELLAR_DOMAIN,
        ),
    );
    Setup {
        landfall: LandfallClient::new(&e, &landfall_id),
        token: token::Client::new(&e, &token_addr),
        tmm: MockTokenMessengerClient::new(&e, &tmm),
        owner,
        landfall_id,
        e,
    }
}

fn payload(a: &Address) -> BytesN<32> {
    match a.to_payload().unwrap() {
        AddressPayload::ContractIdHash(h) => h,
        AddressPayload::AccountIdPublicKeyEd25519(k) => k,
    }
}

fn u32be(v: u32) -> [u8; 4] {
    v.to_be_bytes()
}

fn u256be(v: u128) -> [u8; 32] {
    let mut out = [0u8; 32];
    out[16..].copy_from_slice(&v.to_be_bytes());
    out
}

/// Builds a CCTP v2 burn message. `amount` and `fee` are 6-decimal units, as on the wire.
#[allow(clippy::too_many_arguments)]
fn cctp_message(
    e: &Env,
    dest_domain: u32,
    dest_caller: &BytesN<32>,
    mint_recipient: &BytesN<32>,
    amount: u128,
    fee: u128,
    nonce: u8,
    hook: &Bytes,
) -> Bytes {
    let mut m = Bytes::new(e);
    m.extend_from_array(&u32be(1)); // version
    m.extend_from_array(&u32be(BASE_DOMAIN)); // source domain
    m.extend_from_array(&u32be(dest_domain));
    m.extend_from_array(&[nonce; 32]); // nonce
    m.extend_from_array(&[0x11; 32]); // sender (remote TokenMessenger)
    m.extend_from_array(&[0x22; 32]); // recipient (local TokenMessengerMinter)
    m.extend_from_array(&dest_caller.to_array());
    m.extend_from_array(&u32be(2000)); // min finality
    m.extend_from_array(&u32be(2000)); // finality executed
                                       // burn message body
    m.extend_from_array(&u32be(1)); // body version
    m.extend_from_array(&[0x33; 32]); // burn token
    m.extend_from_array(&mint_recipient.to_array());
    m.extend_from_array(&u256be(amount));
    m.extend_from_array(&[0x44; 32]); // message sender (payer on Base)
    m.extend_from_array(&u256be(fee)); // max fee
    m.extend_from_array(&u256be(fee)); // fee executed
    m.extend_from_array(&[0u8; 32]); // expiration block
    m.append(hook);
    m
}

fn valid(e: &Env) -> Bytes {
    Bytes::from_slice(e, b"valid")
}

fn reference(e: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(e, &[n; 32])
}

fn refund_to(e: &Env) -> BytesN<32> {
    let mut a = [0u8; 32];
    a[12..].copy_from_slice(&[0xAB; 20]); // left-padded EVM address
    BytesN::from_array(e, &a)
}

/// Pays `id` from Base for `usdc6` 6-decimal units, with a refund route.
fn settle_from_base(s: &Setup, id: u64, usdc6: u128, nonce: u8) -> Option<u64> {
    let me = payload(&s.landfall_id);
    let hook = encode_hook(&s.e, id, Some((BASE_DOMAIN, refund_to(&s.e))));
    let msg = cctp_message(&s.e, STELLAR_DOMAIN, &me, &me, usdc6, 0, nonce, &hook);
    s.landfall.settle_cctp(&msg, &valid(&s.e))
}

// ---------- hook encoding ----------

#[test]
fn hook_round_trip() {
    let e = Env::default();
    let h = encode_hook(&e, 42, Some((BASE_DOMAIN, refund_to(&e))));
    assert_eq!(h.len(), 53);
    assert_eq!(
        parse_hook(&e, &h),
        Some(Hook {
            invoice_id: 42,
            refund: Some((BASE_DOMAIN, refund_to(&e)))
        })
    );
    let short = encode_hook(&e, 7, None);
    assert_eq!(parse_hook(&e, &short).unwrap().refund, None);
}

#[test]
fn hook_rejects_garbage_without_panicking() {
    let e = Env::default();
    assert_eq!(parse_hook(&e, &Bytes::new(&e)), None);
    assert_eq!(parse_hook(&e, &Bytes::from_slice(&e, &[0u8; 40])), None);
    let mut wrong_version = encode_hook(&e, 1, None);
    wrong_version.set(8, 9);
    assert_eq!(parse_hook(&e, &wrong_version), None);
    // Circle forwarder-style hook (zero magic) is not a Landfall hook.
    assert_eq!(parse_hook(&e, &Bytes::from_slice(&e, &[0u8; 64])), None);
}

// ---------- direct payments ----------

#[test]
fn direct_exact_payment_marks_paid() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    assert_eq!(id, 1);
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 100 * USDC);

    s.landfall.pay(&payer, &id, &(100 * USDC));
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.status, Status::Paid);
    assert_eq!(inv.applied, 100 * USDC);
    assert_eq!(s.landfall.totals().available, 100 * USDC);
    assert_eq!(s.landfall.unassigned(), 0);
}

fn fund(s: &Setup, who: &Address, amount: i128) {
    // The SAC admin is the mock transmitter; mint through it.
    let admin = token::StellarAssetClient::new(&s.e, &s.token.address);
    admin.mint(who, &amount);
}

#[test]
fn partial_then_complete() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 100 * USDC);
    s.landfall.pay(&payer, &id, &(40 * USDC));
    assert_eq!(s.landfall.invoice(&id).status, Status::Partial);
    s.landfall.pay(&payer, &id, &(60 * USDC));
    assert_eq!(s.landfall.invoice(&id).status, Status::Paid);
}

#[test]
fn direct_overpay_holds_surplus_and_refunds_on_stellar() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 130 * USDC);
    s.landfall.pay(&payer, &id, &(130 * USDC));
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.status, Status::Overpaid);
    assert_eq!(inv.surplus, 30 * USDC);
    assert_eq!(s.landfall.totals().held, 30 * USDC);

    // Owner cannot withdraw the surplus.
    let r = s
        .landfall
        .try_withdraw(MuxedAddress::from(s.owner.clone()), &(101 * USDC));
    assert_eq!(r, Err(Ok(Error::ExceedsAvailable.into())));

    s.landfall.refund_stellar(
        &s.owner,
        &id,
        MuxedAddress::from(payer.clone()),
        &(30 * USDC),
    );
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.status, Status::Paid);
    assert_eq!(inv.refunded, 30 * USDC);
    assert_eq!(s.token.balance(&payer), 30 * USDC);
    assert_eq!(s.landfall.totals().held, 0);
}

#[test]
fn cannot_pay_paid_or_void_invoice_directly() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 30 * USDC);
    s.landfall.pay(&payer, &id, &(10 * USDC));
    assert_eq!(
        s.landfall.try_pay(&payer, &id, &USDC),
        Err(Ok(Error::InvoiceNotPayable.into()))
    );
    let id2 = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 2));
    s.landfall.void_invoice(&id2);
    assert_eq!(
        s.landfall.try_pay(&payer, &id2, &USDC),
        Err(Ok(Error::InvoiceNotPayable.into()))
    );
}

#[test]
fn void_refused_after_payment() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, USDC);
    s.landfall.pay(&payer, &id, &USDC);
    assert_eq!(
        s.landfall.try_void_invoice(&id),
        Err(Ok(Error::InvoiceHasPayments.into()))
    );
}

#[test]
fn rejects_non_positive_amounts() {
    let s = setup();
    assert_eq!(
        s.landfall.try_create_invoice(&0, &0, &reference(&s.e, 1)),
        Err(Ok(Error::InvalidAmount.into()))
    );
    let id = s.landfall.create_invoice(&USDC, &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    assert_eq!(
        s.landfall.try_pay(&payer, &id, &-1),
        Err(Ok(Error::InvalidAmount.into()))
    );
}

// ---------- cross-chain (CCTP) ----------

#[test]
fn cctp_payment_credits_invoice_atomically() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    // 100 USDC on Base = 100_000_000 six-decimal units.
    let got = settle_from_base(&s, id, 100_000_000, 1);
    assert_eq!(got, Some(id));
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.status, Status::Paid);
    assert_eq!(inv.received, 100 * USDC); // 6 → 7 decimals
    assert!(inv.has_refund_route);
    assert_eq!(inv.refund_domain, BASE_DOMAIN);
    assert_eq!(inv.refund_to, refund_to(&s.e));
    assert_eq!(s.token.balance(&s.landfall_id), 100 * USDC);
}

#[test]
fn cctp_credits_amount_net_of_fee() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    let me = payload(&s.landfall_id);
    let hook = encode_hook(&s.e, id, None);
    // 100 USDC sent, 0.01 USDC fee taken by CCTP: invoice is short by the fee.
    let msg = cctp_message(
        &s.e,
        STELLAR_DOMAIN,
        &me,
        &me,
        100_000_000,
        10_000,
        1,
        &hook,
    );
    s.landfall.settle_cctp(&msg, &valid(&s.e));
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.received, 100 * USDC - 100_000);
    assert_eq!(inv.status, Status::Partial);
}

#[test]
fn cctp_replay_is_rejected() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    settle_from_base(&s, id, 50_000_000, 7);
    let me = payload(&s.landfall_id);
    let hook = encode_hook(&s.e, id, Some((BASE_DOMAIN, refund_to(&s.e))));
    let msg = cctp_message(&s.e, STELLAR_DOMAIN, &me, &me, 50_000_000, 0, 7, &hook);
    assert!(s.landfall.try_settle_cctp(&msg, &valid(&s.e)).is_err());
    assert_eq!(s.landfall.invoice(&id).received, 50 * USDC);
}

#[test]
fn cctp_checks_destination_fields() {
    let s = setup();
    let id = s.landfall.create_invoice(&USDC, &0, &reference(&s.e, 1));
    let me = payload(&s.landfall_id);
    let other = BytesN::from_array(&s.e, &[9u8; 32]);
    let hook = encode_hook(&s.e, id, None);

    let wrong_domain = cctp_message(&s.e, 5, &me, &me, 1_000_000, 0, 1, &hook);
    assert_eq!(
        s.landfall.try_settle_cctp(&wrong_domain, &valid(&s.e)),
        Err(Ok(Error::WrongDestinationDomain.into()))
    );
    let wrong_caller = cctp_message(&s.e, STELLAR_DOMAIN, &other, &me, 1_000_000, 0, 2, &hook);
    assert_eq!(
        s.landfall.try_settle_cctp(&wrong_caller, &valid(&s.e)),
        Err(Ok(Error::WrongDestinationCaller.into()))
    );
    let wrong_recipient = cctp_message(&s.e, STELLAR_DOMAIN, &me, &other, 1_000_000, 0, 3, &hook);
    assert_eq!(
        s.landfall.try_settle_cctp(&wrong_recipient, &valid(&s.e)),
        Err(Ok(Error::WrongMintRecipient.into()))
    );
    assert_eq!(
        s.landfall
            .try_settle_cctp(&Bytes::from_slice(&s.e, &[1u8; 100]), &valid(&s.e)),
        Err(Ok(Error::MalformedMessage.into()))
    );
}

#[test]
fn cctp_bad_attestation_reverts_everything() {
    let s = setup();
    let id = s.landfall.create_invoice(&USDC, &0, &reference(&s.e, 1));
    let me = payload(&s.landfall_id);
    let hook = encode_hook(&s.e, id, None);
    let msg = cctp_message(&s.e, STELLAR_DOMAIN, &me, &me, 1_000_000, 0, 1, &hook);
    assert!(s
        .landfall
        .try_settle_cctp(&msg, &Bytes::from_slice(&s.e, b"forged"))
        .is_err());
    assert_eq!(s.landfall.invoice(&id).received, 0);
}

#[test]
fn cctp_to_unknown_or_void_invoice_stays_unassigned_then_can_be_matched() {
    let s = setup();
    let me = payload(&s.landfall_id);
    // Unknown invoice id 99.
    let msg = cctp_message(
        &s.e,
        STELLAR_DOMAIN,
        &me,
        &me,
        5_000_000,
        0,
        1,
        &encode_hook(&s.e, 99, None),
    );
    assert_eq!(s.landfall.settle_cctp(&msg, &valid(&s.e)), None);
    // No hook at all.
    let msg2 = cctp_message(
        &s.e,
        STELLAR_DOMAIN,
        &me,
        &me,
        5_000_000,
        0,
        2,
        &Bytes::new(&s.e),
    );
    assert_eq!(s.landfall.settle_cctp(&msg2, &valid(&s.e)), None);
    // Void invoice.
    let void_id = s.landfall.create_invoice(&USDC, &0, &reference(&s.e, 9));
    s.landfall.void_invoice(&void_id);
    assert_eq!(settle_from_base(&s, void_id, 1_000_000, 3), None);

    assert_eq!(s.landfall.unassigned(), 11 * USDC);
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    s.landfall
        .attribute(&s.owner, &id, &(10 * USDC), &reference(&s.e, 50));
    assert_eq!(s.landfall.invoice(&id).status, Status::Paid);
    assert_eq!(s.landfall.unassigned(), USDC);
}

#[test]
fn cctp_payment_to_paid_invoice_becomes_surplus() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    settle_from_base(&s, id, 10_000_000, 1);
    settle_from_base(&s, id, 3_000_000, 2);
    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.status, Status::Overpaid);
    assert_eq!(inv.surplus, 3 * USDC);
}

// ---------- W addresses / attribution ----------

#[test]
fn transfer_to_w_address_is_attributed_once() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(25 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 25 * USDC);
    // A plain wallet transfer to W(contract, id): the contract is not invoked.
    let w = MuxedAddress::new(s.landfall_id.clone(), id);
    assert_eq!(w.id(), Some(id));
    s.token.transfer(&payer, &w, &(25 * USDC));
    assert_eq!(s.landfall.unassigned(), 25 * USDC);
    assert_eq!(s.landfall.invoice(&id).status, Status::Open);

    let tx_ref = reference(&s.e, 77);
    s.landfall.attribute(&s.owner, &id, &(25 * USDC), &tx_ref);
    assert_eq!(s.landfall.invoice(&id).status, Status::Paid);
    assert!(s.landfall.is_attributed(&tx_ref));
    assert_eq!(
        s.landfall
            .try_attribute(&s.owner, &id, &(25 * USDC), &tx_ref),
        Err(Ok(Error::AlreadyAttributed.into()))
    );
}

#[test]
fn attribution_cannot_exceed_unassigned_money() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(25 * USDC), &0, &reference(&s.e, 1));
    // Paid money is not unassigned, so it cannot be attributed twice either.
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 10 * USDC);
    s.landfall.pay(&payer, &id, &(10 * USDC));
    assert_eq!(
        s.landfall
            .try_attribute(&s.owner, &id, &USDC, &reference(&s.e, 2)),
        Err(Ok(Error::ExceedsUnassigned.into()))
    );
}

#[test]
fn only_owner_or_operator_may_attribute_or_refund() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(5 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 5 * USDC);
    s.token.transfer(
        &payer,
        MuxedAddress::new(s.landfall_id.clone(), id),
        &(5 * USDC),
    );

    let stranger = Address::generate(&s.e);
    assert_eq!(
        s.landfall
            .try_attribute(&stranger, &id, &(5 * USDC), &reference(&s.e, 3)),
        Err(Ok(Error::NotAuthorized.into()))
    );

    let operator = Address::generate(&s.e);
    s.landfall.set_operator(&Some(operator.clone()));
    assert_eq!(s.landfall.operator(), Some(operator.clone()));
    s.landfall
        .attribute(&operator, &id, &(5 * USDC), &reference(&s.e, 3));
    assert_eq!(s.landfall.invoice(&id).status, Status::Paid);

    s.landfall.set_operator(&None);
    assert_eq!(s.landfall.operator(), None);
}

// ---------- refunds over CCTP ----------

#[test]
fn overpayment_from_base_is_refunded_to_base() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(100 * USDC), &0, &reference(&s.e, 1));
    // 130 USDC arrives from Base, plus 5 units of 7th-decimal dust via the W address.
    settle_from_base(&s, id, 130_000_000, 1);
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 5);
    s.token
        .transfer(&payer, MuxedAddress::new(s.landfall_id.clone(), id), &5);
    s.landfall.attribute(&s.owner, &id, &5, &reference(&s.e, 2));

    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.surplus, 30 * USDC + 5);

    let burned = s.landfall.refund_cctp(&s.owner, &id, &1_000);
    assert_eq!(burned, 30 * USDC); // dust of 5 units cannot cross CCTP
    let burn = s.tmm.last_burn().unwrap();
    assert_eq!(burn.caller, s.landfall_id);
    assert_eq!(burn.amount, 30 * USDC);
    assert_eq!(burn.destination_domain, BASE_DOMAIN);
    assert_eq!(burn.mint_recipient, refund_to(&s.e));
    assert_eq!(burn.max_fee, 1_000);
    assert_eq!(burn.min_finality_threshold, 2000);

    let inv = s.landfall.invoice(&id);
    assert_eq!(inv.surplus, 5);
    assert_eq!(inv.refunded, 30 * USDC);
    assert_eq!(s.token.balance(&s.landfall_id), 100 * USDC + 5);
    assert_eq!(s.landfall.totals().held, 5);
}

#[test]
fn cctp_refund_needs_a_route_and_a_surplus() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 12 * USDC);
    s.landfall.pay(&payer, &id, &(12 * USDC));
    assert_eq!(
        s.landfall.try_refund_cctp(&s.owner, &id, &0),
        Err(Ok(Error::NoRefundRoute.into()))
    );
    let id2 = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 2));
    settle_from_base(&s, id2, 10_000_000, 1);
    assert_eq!(
        s.landfall.try_refund_cctp(&s.owner, &id2, &0),
        Err(Ok(Error::NoSurplus.into()))
    );
}

// ---------- owner ----------

#[test]
fn withdraw_only_available_money() {
    let s = setup();
    let id = s
        .landfall
        .create_invoice(&(10 * USDC), &0, &reference(&s.e, 1));
    settle_from_base(&s, id, 12_000_000, 1);
    let dest = Address::generate(&s.e);
    s.landfall
        .withdraw(MuxedAddress::from(dest.clone()), &(10 * USDC));
    assert_eq!(s.token.balance(&dest), 10 * USDC);
    assert_eq!(
        s.landfall
            .try_withdraw(MuxedAddress::from(dest.clone()), &1),
        Err(Ok(Error::ExceedsAvailable.into()))
    );
    // Surplus is still there for the payer.
    assert_eq!(s.token.balance(&s.landfall_id), 2 * USDC);
}

#[test]
fn ownership_moves_to_a_new_account() {
    let s = setup();
    let passkey_account = Address::generate(&s.e);
    s.landfall.set_owner(&passkey_account);
    assert_eq!(s.landfall.config().owner, passkey_account);
}

// ---------- accounting invariant ----------

/// Runs a long pseudo-random sequence of every operation and checks after
/// each step that the contract always holds at least what it owes:
/// `balance ≥ available + held`, and `unassigned = balance − available − held`.
#[test]
fn accounting_invariant_holds_under_random_operations() {
    let s = setup();
    let payer = Address::generate(&s.e);
    fund(&s, &payer, 1_000_000 * USDC);
    let mut seed: u64 = 0x9E37_79B9_7F4A_7C15;
    let mut next = || {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed
    };
    let mut nonce: u8 = 0;
    let mut refs: u8 = 100;
    let mut ids = std::vec::Vec::new();

    for _ in 0..200 {
        let op = next() % 8;
        let amt = ((next() % 50) as i128 + 1) * USDC / 2;
        match op {
            0 => {
                ids.push(s.landfall.create_invoice(&amt, &0, &reference(&s.e, 1)));
            }
            1 if !ids.is_empty() => {
                let id = ids[(next() as usize) % ids.len()];
                let _ = s.landfall.try_pay(&payer, &id, &amt);
            }
            2 if !ids.is_empty() && nonce < 250 => {
                nonce += 1;
                let id = ids[(next() as usize) % ids.len()];
                settle_from_base(&s, id, (amt / 10) as u128, nonce);
            }
            3 if !ids.is_empty() => {
                let id = ids[(next() as usize) % ids.len()];
                s.token
                    .transfer(&payer, MuxedAddress::new(s.landfall_id.clone(), id), &amt);
                refs = refs.wrapping_add(1);
                let _ = s
                    .landfall
                    .try_attribute(&s.owner, &id, &amt, &reference(&s.e, refs));
            }
            4 if !ids.is_empty() => {
                let id = ids[(next() as usize) % ids.len()];
                let _ = s.landfall.try_refund_cctp(&s.owner, &id, &0);
            }
            5 if !ids.is_empty() => {
                let id = ids[(next() as usize) % ids.len()];
                let surplus = s.landfall.invoice(&id).surplus;
                if surplus > 0 {
                    s.landfall.refund_stellar(
                        &s.owner,
                        &id,
                        MuxedAddress::from(payer.clone()),
                        &surplus,
                    );
                }
            }
            6 => {
                let avail = s.landfall.totals().available;
                if avail > 0 {
                    s.landfall.withdraw(
                        MuxedAddress::from(s.owner.clone()),
                        &(avail / 2 + 1).min(avail),
                    );
                }
            }
            _ => {
                // Stray transfer to the bare contract address (no id).
                s.token
                    .transfer(&payer, MuxedAddress::from(s.landfall_id.clone()), &amt);
            }
        }
        let t = s.landfall.totals();
        let bal = s.token.balance(&s.landfall_id);
        assert!(t.available >= 0 && t.held >= 0);
        assert!(
            bal >= t.available + t.held,
            "contract owes more than it holds"
        );
        assert_eq!(s.landfall.unassigned(), bal - t.available - t.held);
        for id in ids.iter() {
            let inv = s.landfall.invoice(id);
            assert!(inv.applied <= inv.amount);
            assert_eq!(inv.received, inv.applied + inv.surplus + inv.refunded);
        }
    }
}
