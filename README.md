# OrbitPay Guard

**x402-style pay-per-call API gateway for AI agents, settled in XLM on Stellar.**

AI agents increasingly need to buy small things on their own — an API call, a data
feed, a compute job. OrbitPay Guard is the paywall that lets them: an agent hits a
premium endpoint, gets `HTTP 402 Payment Required` with a Stellar invoice, pays in
XLM, and the gateway verifies the payment on Horizon and unlocks the resource.
No accounts, no API keys, no card on file — just a Stellar wallet and a budget cap.

Built for **Stellar Hacks: Full Orbit** (agent payments track of the '26 mixtape:
"x402 and MPP payments are live" on Stellar).

## How it works

```
Agent                          OrbitPay Guard                  Stellar (Horizon)
  │  GET /api/premium?agent=a1       │                                │
  │ ───────────────────────────────▶ │                                │
  │  402 { invoice: payTo,           │                                │
  │        amountXlm, memo }         │                                │
  │ ◀─────────────────────────────── │                                │
  │  pay amountXlm XLM, memo_text    │                                │
  │ ───────────────────────────────────────────────────────────────▶ │
  │  POST /api/verify {invoiceId,    │  fetch tx, check destination,  │
  │                     txHash}      │  amount, memo, asset, replay   │
  │ ───────────────────────────────▶ │ ─────────────────────────────▶ │
  │  200 { ok, unlock }              │                                │
  │ ◀─────────────────────────────── │                                │
  │  GET /api/premium?agent=a1&invoice=<id>  →  200 premium data     │
```

Safety rails built in:

- **Per-agent budget cap** — an agent that would exceed its cap gets `429 budget_exceeded`
  instead of a new invoice.
- **Replay protection** — a transaction hash can pay exactly one invoice, ever.
- **Invoice expiry** — invoices die after 5 minutes.
- **Strict verification** — destination, memo, asset (native XLM) and amount are all
  checked against the on-chain payment before unlocking.
- **Spend reporting** — `GET /api/spend?agent=<id>` returns what an agent has spent.

## How to run

Requirements: Node.js 20+. No secrets, no API keys. Everything runs on **Stellar
testnet** with friendbot funds — no real money.

```bash
npm install
npm test        # 6 unit tests: invoice, replay, expiry, budget, validation
npm run demo    # full end-to-end demo on testnet (see below)
```

`npm run demo` is the one command that shows the whole flow: it creates a fresh
pay-to account, funds it via friendbot, starts the gateway on
`http://localhost:4021`, then runs a demo agent that gets a 402, pays 0.10 testnet
XLM, verifies, and unlocks the premium resource.

To run the gateway standalone against your own testnet account:

```bash
PAY_TO=G...your-testnet-public-key... npm start
# then, in another terminal:
node src/agent-client.js http://localhost:4021 my-agent-1
```

Environment variables: `PAY_TO` (required for `npm start`), `PORT` (default 4021).

## Verified on Stellar testnet

A real end-to-end run on 2026-12-18:

| Item | Value |
|---|---|
| Gateway pay-to account | `GDQC4JY33OLBE7PRXTYM5ARK2APBSMHXIOJMT7E5RL4EFMPWYNARBMWJ` |
| Demo agent wallet | `GDYF4436HWUJF4RQ2NIQ3IYPZREXQW6BWOAKPDDEJFYWMTROJTTOSR3N` |
| Payment transaction | [`c7920c347d1287acb4761b0f8a143fdc0fef933cd068a3657e6b183c9d79c185`](https://stellar.expert/explorer/testnet/tx/c7920c347d1287acb4761b0fef933cd068a3657e6b183c9d79c185) |
| Amount | 0.10 XLM (testnet), memo `f1ac9d010985b5a68e4954980604` |
| Result | HTTP 402 → payment → Horizon verification → HTTP 200 premium data; pay-to balance 10000.0000000 → 10000.1000000 XLM |

Judges can re-run `npm run demo` to reproduce the full flow with fresh accounts.

## Project layout

```
src/invoice.js       invoice store, budget caps, replay protection (pure logic)
src/stellar.js       friendbot funding, XLM payment, Horizon verification
src/server.js        the 402 gateway (node:http, no framework)
src/agent-client.js  demo AI-agent client that pays and unlocks
scripts/demo.mjs     one-command end-to-end testnet demo
test/                unit tests (node --test)
```

## What's finished / what's not

Finished and verified: the full 402 → pay → verify → unlock loop on testnet,
budget caps, replay protection, expiry, spend reporting, unit tests.

Honest limitations: invoice/spend state is in-memory (a production version would
persist it); settlement is native XLM on testnet (mainnet + stablecoins like USDC
are a config change: asset + Horizon URL + network passphrase); the premium
resource is a demo payload. No Soroban contract is used — verification reads
Horizon directly, which keeps the gateway deployable anywhere Node runs.

## License

MIT
