use soroban_sdk::{contracterror, contractevent, contracttype, Address, BytesN};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvoiceNotFound = 1,
    InvalidAmount = 2,
    InvoiceNotPayable = 3,
    AlreadyAttributed = 4,
    ExceedsUnassigned = 5,
    ExceedsAvailable = 6,
    InvoiceHasPayments = 7,
    NoSurplus = 8,
    NoRefundRoute = 9,
    WrongDestinationDomain = 10,
    WrongDestinationCaller = 11,
    WrongMintRecipient = 12,
    MalformedMessage = 13,
    NothingMinted = 14,
    NotAuthorized = 15,
    MessageRejected = 16,
}

/// Lifecycle of an invoice.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Status {
    /// Issued, nothing received yet.
    Open,
    /// Some money received, less than the amount due.
    Partial,
    /// Exactly the amount due received (or surplus already returned).
    Paid,
    /// More than the amount due received; the surplus is held for refund.
    Overpaid,
    /// Cancelled before any payment.
    Void,
}

/// Where a payment came from.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Source {
    /// `pay`, called by a Stellar wallet.
    Direct,
    /// `settle_cctp`, a Circle CCTP message from another chain.
    Cctp,
    /// `attribute`, a transfer to the invoice's W address or a manual match.
    Attributed,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Invoice {
    /// Amount due, in token units (7 decimals for USDC).
    pub amount: i128,
    /// Total received for this invoice.
    pub received: i128,
    /// Part of `received` applied to `amount` (never above `amount`).
    pub applied: i128,
    /// Part of `received` above `amount`, held for refund.
    pub surplus: i128,
    /// Surplus already returned to the payer.
    pub refunded: i128,
    /// Unix seconds; informational.
    pub due: u64,
    /// Hash of the off-chain invoice document or number. No personal data on-chain.
    pub reference: BytesN<32>,
    pub status: Status,
    /// Whether a CCTP refund route was learned from a cross-chain payment.
    pub has_refund_route: bool,
    /// CCTP domain to refund an overpayment to (valid if `has_refund_route`).
    pub refund_domain: u32,
    /// Recipient on `refund_domain`, as CCTP bytes32 (valid if `has_refund_route`).
    pub refund_to: BytesN<32>,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub owner: Address,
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
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Totals {
    /// Money applied to invoices and not yet withdrawn by the owner.
    pub available: i128,
    /// Sum of all invoice surpluses awaiting refund.
    pub held: i128,
}

#[contracttype]
pub enum DataKey {
    Config,
    Operator,
    Totals,
    NextId,
    Invoice(u64),
    /// Marks an external payment reference (Stellar tx hash + op index hash) as attributed.
    Seen(BytesN<32>),
}

// ---------- events ----------

#[contractevent(topics = ["invoice_created"], data_format = "map")]
pub struct InvoiceCreated {
    #[topic]
    pub id: u64,
    pub amount: i128,
    pub due: u64,
    pub reference: BytesN<32>,
}

#[contractevent(topics = ["invoice_voided"], data_format = "map")]
pub struct InvoiceVoided {
    #[topic]
    pub id: u64,
}

#[contractevent(topics = ["payment_credited"], data_format = "map")]
pub struct PaymentCredited {
    #[topic]
    pub id: u64,
    pub source: Source,
    pub amount: i128,
    pub applied: i128,
    pub surplus: i128,
    pub status: Status,
    /// Source-specific reference: Stellar payer payload for `Direct`, CCTP nonce
    /// for `Cctp`, external tx reference for `Attributed`.
    pub reference: BytesN<32>,
}

#[contractevent(topics = ["cctp_settled"], data_format = "map")]
pub struct CctpSettled {
    #[topic]
    pub nonce: BytesN<32>,
    pub source_domain: u32,
    pub message_sender: BytesN<32>,
    pub minted: i128,
    /// `Some(id)` if credited to an invoice, `None` if left unassigned.
    pub invoice: Option<u64>,
}

#[contractevent(topics = ["surplus_refunded"], data_format = "map")]
pub struct SurplusRefunded {
    #[topic]
    pub id: u64,
    pub amount: i128,
    /// CCTP destination domain, or `None` for a refund on Stellar.
    pub domain: Option<u32>,
    pub recipient: BytesN<32>,
}

#[contractevent(topics = ["withdrawn"], data_format = "map")]
pub struct Withdrawn {
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["operator_set"], data_format = "map")]
pub struct OperatorSet {
    pub operator: Option<Address>,
}
