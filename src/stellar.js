// Stellar testnet helpers: friendbot funding, payment, Horizon verification.
import * as StellarSdk from "@stellar/stellar-sdk";

export const HORIZON = "https://horizon-testnet.stellar.org";
export const server = new StellarSdk.Horizon.Server(HORIZON);
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;

export async function fundWithFriendbot(publicKey) {
  const res = await fetch(
    `https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`
  );
  if (!res.ok) throw new Error(`friendbot failed: HTTP ${res.status}`);
  return res.json();
}

export async function loadAccount(publicKey) {
  return server.loadAccount(publicKey);
}

export async function xlmBalance(publicKey) {
  const acct = await server.loadAccount(publicKey);
  const native = acct.balances.find((b) => b.asset_type === "native");
  return native ? native.balance : "0";
}

// Pay `amountXlm` from keypair to destination with memo_text. Returns tx hash.
export async function payXlm(keypair, destination, amountXlm, memo) {
  const account = await server.loadAccount(keypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      StellarSdk.Operation.payment({
        destination,
        asset: StellarSdk.Asset.native(),
        amount: amountXlm,
      })
    )
    .addMemo(StellarSdk.Memo.text(memo))
    .setTimeout(60)
    .build();
  tx.sign(keypair);
  const hash = tx.hash().toString("hex");
  // Submit via plain fetch (the SDK's bundled HTTP client is unreliable in
  // some sandboxes); on a network error, check whether the tx landed anyway.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${HORIZON}/transactions`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ tx: tx.toEnvelope().toXDR("base64") }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.hash) return body.hash;
      if (res.status === 400 && body.extras?.result_codes?.transaction === "tx_bad_seq") {
        throw new Error(`submit rejected: ${JSON.stringify(body.extras)}`);
      }
      if (!res.ok) throw new Error(`submit HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
      return hash;
    } catch (e) {
      const landed = await fetch(`${HORIZON}/transactions/${hash}`)
        .then((r) => r.ok)
        .catch(() => false);
      if (landed) return hash;
      if (attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  return hash;
}

// Fetch a payment operation + its transaction memo from Horizon for verification.
export async function fetchPayment(txHash) {
  const tx = await server.transactions().transaction(txHash).call();
  const ops = await server.operations().forTransaction(txHash).call();
  const pay = ops.records.find((o) => o.type === "payment");
  if (!pay) return null;
  return {
    hash: txHash,
    from: pay.from,
    to: pay.to,
    amount: pay.amount,
    asset: pay.asset_type === "native" ? "native" : `${pay.asset_code}:${pay.asset_issuer}`,
    memo: tx.memo ?? null,
    ledger: tx.ledger_attr ?? tx.ledger,
    successful: tx.successful,
  };
}
