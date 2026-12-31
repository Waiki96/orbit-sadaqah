// Verify every claim in proof.json against live Stellar testnet Horizon.
// No keys needed: read-only. Exit code 0 only if all donations check out
// (recipient, amount, donor, and campaign memo).
import { readFile } from "node:fs/promises";

const HORIZON = process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";
const proof = JSON.parse(
  await readFile(new URL("../proof.json", import.meta.url), "utf8"),
);

let failures = 0;
for (const d of proof.donations) {
  const res = await fetch(`${HORIZON}/transactions/${d.txHash}/operations`);
  const ops = res.ok ? (await res.json())._embedded.records : [];
  const pay = ops.find((o) => o.type === "payment" && o.asset_type === "native");
  const txRes = await fetch(`${HORIZON}/transactions/${d.txHash}`);
  const tx = txRes.ok ? await txRes.json() : {};
  const checks = {
    successful: tx.successful === true,
    memo: tx.memo === `OSD:${d.campaignId}`,
    recipient: pay?.to === proof.treasury,
    donor: pay?.from === d.donor,
    amount: Number(pay?.amount) === Number(d.amount),
  };
  const ok = Object.values(checks).every(Boolean);
  if (!ok) failures++;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${d.campaignId} ${d.amount} XLM ${d.txHash.slice(0, 12)}…`,
    ok ? "" : checks,
  );
}
console.log(
  failures === 0
    ? `\nAll ${proof.donations.length} donations verified on Stellar testnet. Treasury: ${proof.treasury}`
    : `\n${failures} donation(s) FAILED verification.`,
);
process.exit(failures === 0 ? 0 : 1);
