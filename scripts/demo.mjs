// One-command end-to-end demo on Stellar testnet (no real money):
// creates a fresh pay-to account, funds it via friendbot, starts the gateway,
// then runs the demo agent client which pays 0.10 testnet XLM and unlocks.
import * as StellarSdk from "@stellar/stellar-sdk";
import { spawn } from "node:child_process";
import { createGateway } from "../src/server.js";
import { fundWithFriendbot, xlmBalance } from "../src/stellar.js";

const payTo = StellarSdk.Keypair.random();
console.log(`[demo] gateway pay-to account: ${payTo.publicKey()}`);
await fundWithFriendbot(payTo.publicKey());
console.log(`[demo] pay-to balance: ${await xlmBalance(payTo.publicKey())} XLM (testnet)`);

const { server } = createGateway({ payTo: payTo.publicKey() });
await new Promise((r) => server.listen(4021, r));
console.log("[demo] gateway listening on http://localhost:4021");

const child = spawn("node", ["src/agent-client.js", "http://localhost:4021", "demo-agent-1"], {
  stdio: "inherit",
});
const code = await new Promise((r) => child.on("close", r));
console.log(`[demo] pay-to balance after payment: ${await xlmBalance(payTo.publicKey())} XLM (testnet)`);
server.close();
process.exit(code ?? 1);
