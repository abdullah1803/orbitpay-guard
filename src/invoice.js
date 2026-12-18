// OrbitPay Guard — invoice + budget + replay-protection core (pure logic, unit-tested).
import { createHash, randomUUID } from "node:crypto";

export function memoForInvoice(id) {
  // Stellar memo_text max 28 bytes; use a short deterministic tag.
  return createHash("sha256").update(id).digest("hex").slice(0, 28);
}

export class InvoiceStore {
  constructor({ priceXlm = "0.10", ttlMs = 5 * 60 * 1000 } = {}) {
    this.priceXlm = priceXlm;
    this.ttlMs = ttlMs;
    this.invoices = new Map(); // id -> invoice
    this.usedTxHashes = new Set(); // replay protection
    this.spentByAgent = new Map(); // agentId -> stroops spent
  }

  createInvoice(agentId, resource, payTo) {
    const id = randomUUID();
    const invoice = {
      id,
      agentId,
      resource,
      payTo,
      amountXlm: this.priceXlm,
      memo: memoForInvoice(id),
      status: "pending",
      createdAt: Date.now(),
      expiresAt: Date.now() + this.ttlMs,
      txHash: null,
    };
    this.invoices.set(id, invoice);
    return invoice;
  }

  get(id) {
    return this.invoices.get(id) ?? null;
  }

  // Returns {ok, reason}. Checks expiry, replay, amount, destination, memo.
  validatePayment(invoice, payment) {
    if (!invoice) return { ok: false, reason: "unknown_invoice" };
    if (invoice.status === "paid") return { ok: false, reason: "already_paid" };
    if (Date.now() > invoice.expiresAt) return { ok: false, reason: "expired" };
    if (this.usedTxHashes.has(payment.hash)) return { ok: false, reason: "replay" };
    if (payment.to !== invoice.payTo) return { ok: false, reason: "wrong_destination" };
    if (payment.memo !== invoice.memo) return { ok: false, reason: "wrong_memo" };
    if (Number(payment.amount) < Number(invoice.amountXlm))
      return { ok: false, reason: "underpaid" };
    if (payment.asset !== "native") return { ok: false, reason: "wrong_asset" };
    return { ok: true };
  }

  markPaid(invoice, payment) {
    invoice.status = "paid";
    invoice.txHash = payment.hash;
    this.usedTxHashes.add(payment.hash);
    const stroops = Math.round(Number(payment.amount) * 1e7);
    this.spentByAgent.set(
      invoice.agentId,
      (this.spentByAgent.get(invoice.agentId) ?? 0) + stroops
    );
    return invoice;
  }

  spentXlm(agentId) {
    return ((this.spentByAgent.get(agentId) ?? 0) / 1e7).toFixed(7);
  }

  withinBudget(agentId, capXlm) {
    return Number(this.spentXlm(agentId)) + Number(this.priceXlm) <= Number(capXlm);
  }
}
