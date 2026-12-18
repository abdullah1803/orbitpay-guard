import { test } from "node:test";
import assert from "node:assert/strict";
import { InvoiceStore, memoForInvoice } from "../src/invoice.js";

const PAY_TO = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

function paymentFor(inv, overrides = {}) {
  return {
    hash: "abc123",
    to: PAY_TO,
    amount: inv.amountXlm,
    asset: "native",
    memo: inv.memo,
    successful: true,
    ...overrides,
  };
}

test("memo is deterministic and <= 28 bytes", () => {
  assert.equal(memoForInvoice("x"), memoForInvoice("x"));
  assert.ok(Buffer.byteLength(memoForInvoice("x")) <= 28);
});

test("happy path: valid payment validates and marks paid", () => {
  const store = new InvoiceStore({ priceXlm: "0.10" });
  const inv = store.createInvoice("agent-1", "premium-data", PAY_TO);
  const pay = paymentFor(inv);
  assert.deepEqual(store.validatePayment(inv, pay), { ok: true });
  store.markPaid(inv, pay);
  assert.equal(inv.status, "paid");
  assert.equal(store.spentXlm("agent-1"), "0.1000000");
});

test("replay: same tx hash cannot pay a second invoice", () => {
  const store = new InvoiceStore({ priceXlm: "0.10" });
  const inv1 = store.createInvoice("agent-1", "premium-data", PAY_TO);
  store.markPaid(inv1, paymentFor(inv1));
  const inv2 = store.createInvoice("agent-1", "premium-data", PAY_TO);
  const replay = paymentFor(inv2, { hash: "abc123" });
  assert.equal(store.validatePayment(inv2, replay).reason, "replay");
});

test("rejects wrong destination, memo, asset and underpayment", () => {
  const store = new InvoiceStore({ priceXlm: "0.10" });
  const inv = store.createInvoice("agent-1", "premium-data", PAY_TO);
  assert.equal(store.validatePayment(inv, paymentFor(inv, { to: "GBAD" })).reason, "wrong_destination");
  assert.equal(store.validatePayment(inv, paymentFor(inv, { memo: "nope" })).reason, "wrong_memo");
  assert.equal(store.validatePayment(inv, paymentFor(inv, { asset: "USDC:GISSUER" })).reason, "wrong_asset");
  assert.equal(store.validatePayment(inv, paymentFor(inv, { amount: "0.01" })).reason, "underpaid");
});

test("expired invoice is rejected", () => {
  const store = new InvoiceStore({ priceXlm: "0.10", ttlMs: -1 });
  const inv = store.createInvoice("agent-1", "premium-data", PAY_TO);
  assert.equal(store.validatePayment(inv, paymentFor(inv)).reason, "expired");
});

test("budget cap blocks agents that would exceed it", () => {
  const store = new InvoiceStore({ priceXlm: "0.60" });
  const inv = store.createInvoice("agent-1", "premium-data", PAY_TO);
  store.markPaid(inv, paymentFor(inv));
  assert.equal(store.withinBudget("agent-1", "1.00"), false);
  assert.equal(store.withinBudget("agent-2", "1.00"), true);
});
