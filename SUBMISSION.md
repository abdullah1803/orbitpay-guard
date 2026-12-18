# DoraHacks submission draft — Stellar Hacks: Full Orbit

> Draft only. Dubay submits from his own DoraHacks account before
> **29 Dec 2026, 20:00 UTC (30 Dec 2026, 03:00 WIB)**.

## Project name

OrbitPay Guard

## Tagline

x402-style pay-per-call API gateway for AI agents, settled in XLM on Stellar.

## Description (paste into DoraHacks)

AI agents increasingly need to buy small things on their own — an API call, a data
feed, a compute job — but today's paywalls assume a human with a card and an
account. OrbitPay Guard is a pay-per-call API gateway built for agents: an agent
requests a premium endpoint, receives HTTP 402 Payment Required with a Stellar
invoice (pay-to address, amount, memo), pays in XLM, and the gateway verifies the
payment on Horizon and unlocks the resource. No accounts, no API keys.

It connects two tracks from the 2026 Stellar mixtape: agent payments (x402/MPP)
and Stellar's fast, cheap settlement. Safety rails are first-class: per-agent
budget caps (an agent over its cap gets 429 instead of an invoice), replay
protection (a transaction hash can pay exactly one invoice), 5-minute invoice
expiry, strict on-chain verification of destination/memo/asset/amount, and spend
reporting per agent.

Everything runs on Stellar testnet with friendbot funds. One command reproduces
the full flow: `npm install && npm run demo`. Unit tests: `npm test` (6 tests).

Verified end-to-end on testnet on 2026-12-18: payment transaction
c7920c347d1287acb4761b0f8a143fdc0fef933cd068a3657e6b183c9d79c185
(0.10 XLM, gateway pay-to GDQC4JY33OLBE7PRXTYM5ARK2APBSMHXIOJMT7E5RL4EFMPWYNARBMWJ),
HTTP 402 → payment → Horizon verification → HTTP 200.

Honest limitations: state is in-memory; settlement is native XLM on testnet
(mainnet/stablecoin is a config change); the premium payload is a demo resource.
No Soroban contract — verification reads Horizon directly.

## Links to fill in at submission

- GitHub repo: https://github.com/abdullah1803/orbitpay-guard
- Demo video: optional per rules; record `npm run demo` output if time allows
- Testnet tx: https://stellar.expert/explorer/testnet/tx/c7920c347d1287acb4761b0f8a143fdc0fef933cd068a3657e6b183c9d79c185

## AI-use disclosure (include if the form asks)

This project was built during the hackathon period with AI coding assistance
(Muse) under the entrant's direction; all code is in the public repo and the
demo runs end-to-end on Stellar testnet.
