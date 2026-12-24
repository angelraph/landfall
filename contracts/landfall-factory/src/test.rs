extern crate std;

use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token, Address, BytesN, Env, IntoVal, MuxedAddress,
};

use crate::{Error, LandfallFactory, LandfallFactoryClient, Template};

/// The exact Landfall code deployed on mainnet, so these tests open what users get.
mod landfall {
    soroban_sdk::contractimport!(file = "testdata/landfall.wasm");
}

const USDC: i128 = 10_000_000;

struct Setup<'a> {
    e: Env,
    factory: LandfallFactoryClient<'a>,
    token: Address,
    operator: Address,
}

fn setup<'a>() -> Setup<'a> {
    let e = Env::default();
    e.mock_all_auths();
    let token = e
        .register_stellar_asset_contract_v2(Address::generate(&e))
        .address();
    let template = Template {
        wasm_hash: e.deployer().upload_contract_wasm(landfall::WASM),
        token: token.clone(),
        transmitter: Address::generate(&e),
        token_messenger: Address::generate(&e),
        local_domain: 27,
    };
    let factory = LandfallFactoryClient::new(&e, &e.register(LandfallFactory, (template,)));
    let operator = Address::generate(&e);
    Setup {
        factory,
        token,
        operator,
        e,
    }
}

#[test]
fn opens_a_working_account_at_the_predicted_address() {
    let s = setup();
    let owner = Address::generate(&s.e);
    let predicted = s.factory.address_of(&owner);
    assert_eq!(s.factory.opened_by(&predicted), None);

    let account = s.factory.open(&owner, &Some(s.operator.clone()));
    assert_eq!(account, predicted);
    assert_eq!(s.factory.opened_by(&account), Some(owner.clone()));

    let lf = landfall::Client::new(&s.e, &account);
    let cfg = lf.config();
    assert_eq!(cfg.owner, owner);
    assert_eq!(cfg.token, s.token);
    assert_eq!(cfg.local_domain, 27);
    assert_eq!(lf.operator(), Some(s.operator.clone()));
    assert_eq!(lf.next_id(), 1);
}

#[test]
fn operator_is_optional() {
    let s = setup();
    let account = s.factory.open(&Address::generate(&s.e), &None);
    assert_eq!(landfall::Client::new(&s.e, &account).operator(), None);
}

#[test]
fn one_account_per_owner() {
    let s = setup();
    let owner = Address::generate(&s.e);
    s.factory.open(&owner, &None);
    assert_eq!(
        s.factory.try_open(&owner, &None),
        Err(Ok(Error::AlreadyOpen.into()))
    );
}

#[test]
fn nobody_can_open_an_account_for_someone_else() {
    let s = setup();
    let owner = Address::generate(&s.e);
    let stranger = Address::generate(&s.e);
    // Only the stranger signs.
    s.e.mock_auths(&[MockAuth {
        address: &stranger,
        invoke: &MockAuthInvoke {
            contract: &s.factory.address,
            fn_name: "open",
            args: (owner.clone(), None::<Address>).into_val(&s.e),
            sub_invokes: &[],
        },
    }]);
    assert!(s.factory.try_open(&owner, &None).is_err());
}

#[test]
fn accounts_never_share_money_or_owners() {
    let s = setup();
    let (ann, bob) = (Address::generate(&s.e), Address::generate(&s.e));
    let a = s.factory.open(&ann, &Some(s.operator.clone()));
    let b = s.factory.open(&bob, &Some(s.operator.clone()));
    assert_ne!(a, b);
    let (la, lb) = (
        landfall::Client::new(&s.e, &a),
        landfall::Client::new(&s.e, &b),
    );

    let reference = BytesN::from_array(&s.e, &[1; 32]);
    // Both have an invoice #1; only Ann's is paid.
    assert_eq!(la.create_invoice(&(5 * USDC), &0, &reference), 1);
    assert_eq!(lb.create_invoice(&(5 * USDC), &0, &reference), 1);
    let payer = Address::generate(&s.e);
    token::StellarAssetClient::new(&s.e, &s.token).mint(&payer, &(5 * USDC));
    la.pay(&payer, &1, &(5 * USDC));

    assert_eq!(la.totals().available, 5 * USDC);
    assert_eq!(lb.totals().available, 0);
    let to: MuxedAddress = bob.clone().into();
    assert!(lb.try_withdraw(&to, &USDC).is_err());

    // Bob signing for Ann's contract gets nothing either.
    s.e.mock_auths(&[MockAuth {
        address: &bob,
        invoke: &MockAuthInvoke {
            contract: &a,
            fn_name: "withdraw",
            args: (to.clone(), USDC).into_val(&s.e),
            sub_invokes: &[],
        },
    }]);
    assert!(la.try_withdraw(&to, &USDC).is_err());
    assert_eq!(token::Client::new(&s.e, &s.token).balance(&a), 5 * USDC);
}

/// The hash recorded for mainnet in docs/EVIDENCE.md.
#[test]
fn opens_the_same_code_as_mainnet() {
    let s = setup();
    let hash = s.factory.template().wasm_hash.to_array();
    assert_eq!(&hash[..4], &[0x55, 0x65, 0x24, 0x0c]);
}
