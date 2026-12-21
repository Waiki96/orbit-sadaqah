// Seed OrbitSadaqah on Stellar testnet:
//   1. create a treasury account + two donor accounts (fresh keypairs)
//   2. fund them with Friendbot (free, testnet only)
//   3. send real donations with campaign memos
//   4. write campaigns.json + proof.json (public data only)
// Secret keys are written to ../orbit-sadaqah-secrets.json (mode 600),
// OUTSIDE the repo, and are never printed.
import { writeFile, chmod } from "node:fs/promises";
import { Keypair } from "@stellar/stellar-sdk";
import { fundWithFriendbot, sendDonation, fetchDonationRecords, EXPLORER_TX } from "../src/stellar.js";
import { aggregateDonations } from "../src/lib.js";

const treasury = Keypair.random();
const donorA = Keypair.random();
const donorB = Keypair.random();

console.log("Treasury:", treasury.publicKey());
console.log("Donor A :", donorA.publicKey());
console.log("Donor B :", donorB.publicKey());

for (const [name, kp] of [["treasury", treasury], ["donorA", donorA], ["donorB", donorB]]) {
  await fundWithFriendbot(kp.publicKey());
  console.log(`Friendbot funded ${name}`);
}

const plan = [
  { donor: donorA, campaignId: "majlis-renovation", amount: "25" },
  { donor: donorB, campaignId: "majlis-renovation", amount: "40.5" },
  { donor: donorA, campaignId: "orphan-iftar", amount: "12.25" },
];

const donations = [];
for (const step of plan) {
  const { hash } = await sendDonation({
    donorSecret: step.donor.secret(),
    treasury: treasury.publicKey(),
    campaignId: step.campaignId,
    amount: step.amount,
  });
  console.log(`Donated ${step.amount} XLM -> ${step.campaignId}: ${hash}`);
  donations.push({ ...step, donor: step.donor.publicKey(), txHash: hash, explorerUrl: EXPLORER_TX + hash });
}

// Verify by reading the ledger back through Horizon.
const records = await fetchDonationRecords(treasury.publicKey());
for (const id of ["majlis-renovation", "orphan-iftar"]) {
  const agg = aggregateDonations(records, id, 100);
  console.log(`Verified ${id}: ${agg.totalRaised} XLM from ${agg.donationCount} donation(s), ${agg.uniqueDonors} donor(s)`);
}

const campaigns = [
  {
    id: "majlis-renovation",
    title: "Majlis Ta'lim Renovation",
    description:
      "Renovating the community prayer and study hall roof before the rainy season. Every donation is recorded on Stellar so contributors can audit the fund without asking the committee for a report.",
    goalXlm: 500,
    treasury: treasury.publicKey(),
  },
  {
    id: "orphan-iftar",
    title: "Orphan Iftar Fund",
    description:
      "Daily iftar meals for orphaned children during Ramadan, run by the neighbourhood committee. One treasury, separate memo, fully separate accounting.",
    goalXlm: 200,
    treasury: treasury.publicKey(),
  },
];

await writeFile(new URL("../campaigns.json", import.meta.url), JSON.stringify(campaigns, null, 2) + "\n");
await writeFile(
  new URL("../proof.json", import.meta.url),
  JSON.stringify(
    {
      network: "testnet",
      treasury: treasury.publicKey(),
      donors: [donorA.publicKey(), donorB.publicKey()],
      donations: donations.map(({ donor, campaignId, amount, txHash, explorerUrl }) => ({
        donor, campaignId, amount, txHash, explorerUrl,
      })),
      seededAt: new Date().toISOString(),
    },
    null, 2,
  ) + "\n",
);

const secretsPath = new URL("../../orbit-sadaqah-secrets.json", import.meta.url);
await writeFile(
  secretsPath,
  JSON.stringify(
    { treasury: treasury.secret(), donorA: donorA.secret(), donorB: donorB.secret() },
    null, 2,
  ) + "\n",
  { mode: 0o600 },
);
await chmod(secretsPath, 0o600);
console.log("Wrote campaigns.json + proof.json; secrets stored outside repo (mode 600).");
