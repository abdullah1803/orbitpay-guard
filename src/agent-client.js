// Demo AI-agent client: hits the paywall, pays on Stellar testnet, unlocks.
// Usage: node src/agent-client.js [baseUrl] [agentId]
import * as StellarSdk from "@stellar/stellar-sdk";
import { fundWithFriendbot, payXlm, xlmBalance } from "./stellar.js";

const base = process.argv[2] ?? "http://localhost:4021";
const agentId = process.argv[3] ?? "demo-agent-1";

const wallet = StellarSdk.Keypair.random();
console.log(`[agent] wallet: ${wallet.publicKey()}`);
console.log("[agent] funding via friendbot (testnet)...");
await fundWithFriendbot(wallet.publicKey());
console.log(`[agent] balance: ${await xlmBalance(wallet.publicKey())} XLM (testnet)`);

console.log("[agent] requesting premium resource (expect HTTP 402)...");
let res = await fetch(`${base}/api/premium?agent=${encodeURIComponent(agentId)}`);
let body = await res.json();
console.log(`[agent] HTTP ${res.status}`, JSON.stringify(body, null, 2));
if (res.status !== 402) throw new Error("expected 402 payment_required");

const inv = body.invoice;
console.log(`[agent] paying ${inv.amountXlm} XLM to ${inv.payTo} memo=${inv.memo} ...`);
const txHash = await payXlm(wallet, inv.payTo, inv.amountXlm, inv.memo);
console.log(`[agent] payment tx: ${txHash}`);
console.log(`[agent] explorer: https://stellar.expert/explorer/testnet/tx/${txHash}`);

console.log("[agent] verifying payment with gateway...");
res = await fetch(`${base}/api/verify`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ invoiceId: inv.id, txHash }),
});
body = await res.json();
console.log(`[agent] HTTP ${res.status}`, JSON.stringify(body, null, 2));
if (!body.ok) throw new Error("verification failed");

console.log("[agent] unlocking resource...");
res = await fetch(`${base}${body.unlock}`);
body = await res.json();
console.log(`[agent] HTTP ${res.status}`, JSON.stringify(body, null, 2));

res = await fetch(`${base}/api/spend?agent=${encodeURIComponent(agentId)}`);
console.log("[agent] spend report:", JSON.stringify(await res.json(), null, 2));
console.log("[agent] DEMO OK");
