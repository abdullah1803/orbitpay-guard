// OrbitPay Guard — x402-style pay-per-call API gateway on Stellar testnet.
// GET /api/premium?agent=<id>            -> 402 + invoice (or 200 if ?invoice=<id> paid)
// POST /api/verify {invoiceId, txHash}   -> verifies payment on Horizon, unlocks
// GET /api/spend?agent=<id>              -> agent spend report
import { createServer } from "node:http";
import { InvoiceStore } from "./invoice.js";
import { fetchPayment } from "./stellar.js";

export function createGateway({ payTo, priceXlm = "0.10", budgetCapXlm = "1.00" }) {
  const store = new InvoiceStore({ priceXlm });

  async function handler(req, res) {
    const url = new URL(req.url, "http://localhost");
    const send = (code, body) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body, null, 2));
    };

    if (url.pathname === "/api/premium" && req.method === "GET") {
      const agent = url.searchParams.get("agent") ?? "anonymous";
      const invoiceId = url.searchParams.get("invoice");
      if (invoiceId) {
        const inv = store.get(invoiceId);
        if (inv && inv.status === "paid" && inv.agentId === agent) {
          return send(200, {
            resource: "premium-data",
            data: { signal: "orbitpay-demo", value: 42 },
            receipt: { invoiceId: inv.id, txHash: inv.txHash },
          });
        }
        return send(402, { error: "invoice_not_paid", invoiceId });
      }
      if (!store.withinBudget(agent, budgetCapXlm)) {
        return send(429, {
          error: "budget_exceeded",
          agent,
          spentXlm: store.spentXlm(agent),
          capXlm: budgetCapXlm,
        });
      }
      const invoice = store.createInvoice(agent, "premium-data", payTo);
      return send(402, {
        error: "payment_required",
        protocol: "orbitpay-x402-stellar-testnet",
        invoice: {
          id: invoice.id,
          payTo: invoice.payTo,
          amountXlm: invoice.amountXlm,
          memo: invoice.memo,
          network: "stellar-testnet",
          expiresAt: new Date(invoice.expiresAt).toISOString(),
        },
        howToPay:
          "Send amountXlm XLM (testnet) to payTo with memo_text = memo, then POST /api/verify {invoiceId, txHash}.",
      });
    }

    if (url.pathname === "/api/verify" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      let body;
      try {
        body = JSON.parse(raw || "{}");
      } catch {
        return send(400, { error: "invalid_json" });
      }
      const invoice = store.get(body.invoiceId);
      if (!invoice) return send(404, { error: "unknown_invoice" });
      let payment;
      try {
        payment = await fetchPayment(body.txHash);
      } catch (e) {
        return send(400, { error: "tx_not_found", detail: String(e.message ?? e) });
      }
      if (!payment || !payment.successful)
        return send(400, { error: "payment_not_successful" });
      const verdict = store.validatePayment(invoice, payment);
      if (!verdict.ok) return send(400, { error: verdict.reason });
      store.markPaid(invoice, payment);
      return send(200, {
        ok: true,
        invoiceId: invoice.id,
        txHash: payment.hash,
        unlock: `/api/premium?agent=${encodeURIComponent(invoice.agentId)}&invoice=${invoice.id}`,
      });
    }

    if (url.pathname === "/api/spend" && req.method === "GET") {
      const agent = url.searchParams.get("agent") ?? "anonymous";
      return send(200, { agent, spentXlm: store.spentXlm(agent), capXlm: budgetCapXlm });
    }

    if (url.pathname === "/" && req.method === "GET") {
      return send(200, {
        name: "OrbitPay Guard",
        description: "x402-style pay-per-call API for AI agents, settled in XLM on Stellar testnet.",
        endpoints: ["GET /api/premium?agent=<id>", "POST /api/verify", "GET /api/spend?agent=<id>"],
      });
    }

    return send(404, { error: "not_found" });
  }

  return { server: createServer(handler), store };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const payTo = process.env.PAY_TO;
  if (!payTo) {
    console.error("Set PAY_TO to a Stellar testnet public key (G...). See README.");
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 4021);
  const { server } = createGateway({ payTo });
  server.listen(port, () => console.log(`OrbitPay Guard listening on http://localhost:${port}`));
}
