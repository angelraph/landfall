extern crate std;

use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token, Address, BytesN, Env, IntoVal,
};

use crate::{AgentPay, AgentPayClient};

/// The exact Landfall code deployed on mainnet.
mod landfall {
    soroban_sdk::contractimport!(file = "testdata/landfall.wasm");
}

const USDC: i128 = 10_000_000;

struct Setup<'a> {
    e: Env,
    pay: AgentPayClient<'a>,
    lf: landfall::Client<'a>,
    token: token::TokenClient<'a>,
    operator: Address,
    payer: Address,
}

fn setup<'a>() -> Setup<'a> {
    let e = Env::default();
    e.mock_all_auths();
    let token = e
        .register_stellar_asset_contract_v2(Address::generate(&e))
        .address();
    let owner = Address::generate(&e);
    let operator = Address::generate(&e);
    let payer = Address::generate(&e);
    let lf = landfall::Client::new(
        &e,
        &e.register(
            landfall::WASM,
            (
                &owner,
                &token,
                Address::generate(&e),
                Address::generate(&e),
                27u32,
            ),
        ),
    );
    lf.set_operator(&Some(operator.clone()));
    lf.create_invoice(&USDC, &0, &BytesN::from_array(&e, &[7; 32]));
    token::StellarAssetClient::new(&e, &token).mint(&payer, &(5 * USDC));
    Setup {
        pay: AgentPayClient::new(&e, &e.register(AgentPay, ())),
        lf,
        token: token::TokenClient::new(&e, &token),
        operator,
        payer,
        e,
    }
}

impl Setup<'_> {
    fn reference(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.e, &[n; 32])
    }
    /// Pay invoice 1 with only the approvals an x402 payment has: the payer's for `approved`, and `by`'s own.
    fn pay_as(&self, by: &Address, approved: i128, amount: i128, reference: u8) -> bool {
        let business = &self.lf.address;
        let r = self.reference(reference);
        self.pay
            .mock_auths(&[
                MockAuth {
                    address: &self.payer,
                    invoke: &MockAuthInvoke {
                        contract: &self.token.address,
                        fn_name: "transfer",
                        args: (&self.payer, business, approved).into_val(&self.e),
                        sub_invokes: &[],
                    },
                },
                MockAuth {
                    address: by,
                    invoke: &MockAuthInvoke {
                        contract: &self.pay.address,
                        fn_name: "pay",
                        args: (
                            by,
                            &self.payer,
                            &self.token.address,
                            business,
                            1u64,
                            amount,
                            &r,
                        )
                            .into_val(&self.e),
                        sub_invokes: &[MockAuthInvoke {
                            contract: business,
                            fn_name: "attribute",
                            args: (by, 1u64, amount, &r).into_val(&self.e),
                            sub_invokes: &[],
                        }],
                    },
                },
            ])
            .try_pay(
                by,
                &self.payer,
                &self.token.address,
                business,
                &1,
                &amount,
                &r,
            )
            .is_ok()
    }
    fn assert_untouched(&self) {
        assert_eq!(self.token.balance(&self.payer), 5 * USDC);
        assert_eq!(self.lf.unassigned(), 0);
        assert_eq!(self.lf.invoice(&1).received, 0);
    }
}

#[test]
fn pays_the_invoice_in_one_call() {
    let s = setup();
    assert!(s.pay_as(&s.operator, USDC, USDC, 1));
    let inv = s.lf.invoice(&1);
    assert_eq!(inv.status, landfall::Status::Paid);
    assert_eq!(inv.applied, USDC);
    assert_eq!(s.lf.unassigned(), 0);
    assert_eq!(s.token.balance(&s.payer), 4 * USDC);
    assert_eq!(s.token.balance(&s.pay.address), 0);
}

#[test]
fn a_refused_credit_moves_no_money() {
    let s = setup();
    // A stranger can't credit invoices, so the payer keeps their money.
    assert!(!s.pay_as(&Address::generate(&s.e), USDC, USDC, 1));
    s.assert_untouched();
    s.lf.void_invoice(&1);
    assert!(!s.pay_as(&s.operator, USDC, USDC, 1));
    s.assert_untouched();
}

#[test]
fn takes_only_what_the_payer_approved() {
    let s = setup();
    assert!(!s.pay_as(&s.operator, USDC, 2 * USDC, 1));
    s.assert_untouched();
}

#[test]
fn a_second_payment_for_a_paid_invoice_is_not_taken() {
    let s = setup();
    assert!(s.pay_as(&s.operator, USDC, USDC, 1));
    // A different payment, approved by the payer, that arrived a moment later.
    assert!(!s.pay_as(&s.operator, USDC, USDC, 2));
    assert_eq!(s.token.balance(&s.payer), 4 * USDC);
    assert_eq!(s.lf.invoice(&1).surplus, 0);
}

#[test]
fn part_payments_add_up() {
    let s = setup();
    assert!(s.pay_as(&s.operator, USDC / 4, USDC / 4, 1));
    assert!(!s.pay_as(&s.operator, USDC, USDC, 2));
    assert!(s.pay_as(&s.operator, USDC * 3 / 4, USDC * 3 / 4, 3));
    assert_eq!(s.lf.invoice(&1).status, landfall::Status::Paid);
}

#[test]
fn one_payment_is_credited_once() {
    let s = setup();
    assert!(s.pay_as(&s.operator, USDC / 2, USDC / 2, 1));
    // Still owed the other half, but this reference has been used.
    assert!(!s.pay_as(&s.operator, USDC / 2, USDC / 2, 1));
    assert_eq!(s.lf.invoice(&1).received, USDC / 2);
    assert_eq!(s.lf.unassigned(), 0);
}
