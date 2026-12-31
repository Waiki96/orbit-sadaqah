import { test } from "node:test";
import assert from "node:assert/strict";
import {
  encodeMemo,
  decodeMemo,
  parseAmount,
  truncateAddress,
  aggregateDonations,
  validateCampaign,
} from "../src/lib.js";

test("memo encode/decode round-trips a campaign id", () => {
  assert.equal(encodeMemo("majlis-renovation"), "OSD:majlis-renovation");
  assert.equal(decodeMemo("OSD:majlis-renovation"), "majlis-renovation");
});

test("decodeMemo rejects foreign or malformed memos", () => {
  assert.equal(decodeMemo("hello"), null);
  assert.equal(decodeMemo("OSD:Bad Id!"), null);
  assert.equal(decodeMemo(""), null);
  assert.equal(decodeMemo(undefined), null);
});

test("encodeMemo rejects ids that cannot fit a memo", () => {
  assert.throws(() => encodeMemo("UPPERCASE"));
  assert.throws(() => encodeMemo("a".repeat(21)));
  assert.throws(() => encodeMemo("-leading-dash"));
});

test("parseAmount canonicalizes valid amounts", () => {
  assert.equal(parseAmount("25"), "25");
  assert.equal(parseAmount(" 40.5000000 "), "40.5");
  assert.equal(parseAmount("0.0000001"), "0.0000001");
  assert.equal(parseAmount(12.25), "12.25");
});

test("parseAmount rejects invalid amounts", () => {
  for (const bad of ["0", "-5", "1.12345678", "abc", "", "1e3", "1,000"]) {
    assert.throws(() => parseAmount(bad), undefined, `should reject ${bad}`);
  }
});

test("truncateAddress shortens long addresses only", () => {
  const addr = "G" + "A".repeat(54) + "Z";
  assert.equal(truncateAddress(addr), "GAAA…AAAZ");
  assert.equal(truncateAddress("short"), "short");
});

const records = [
  { from: "GAAA", amount: "25.0000000", memo: "OSD:majlis", txHash: "h1", createdAt: "2026-12-21T10:00:00Z" },
  { from: "GBBB", amount: "40.5", memo: "OSD:majlis", txHash: "h2", createdAt: "2026-12-21T11:00:00Z" },
  { from: "GAAA", amount: "12.25", memo: "OSD:iftar", txHash: "h3", createdAt: "2026-12-21T12:00:00Z" },
  { from: "GCCC", amount: "999", memo: "unrelated", txHash: "h4", createdAt: "2026-12-21T13:00:00Z" },
];

test("aggregateDonations counts only the campaign's own memo", () => {
  const agg = aggregateDonations(records, "majlis", 100);
  assert.equal(agg.totalRaised, 65.5);
  assert.equal(agg.donationCount, 2);
  assert.equal(agg.uniqueDonors, 2);
  assert.equal(agg.progressPercent, 65.5);
  assert.equal(agg.donations[0].txHash, "h2"); // newest first
});

test("aggregateDonations caps progress at 100%", () => {
  const agg = aggregateDonations(records, "iftar", 10);
  assert.equal(agg.totalRaised, 12.25);
  assert.equal(agg.progressPercent, 100);
});

test("validateCampaign accepts a well-formed campaign", () => {
  const c = {
    id: "majlis",
    title: "Majlis Renovation",
    goalXlm: 500,
    treasury: "G" + "A".repeat(55),
  };
  assert.equal(validateCampaign(c), c);
  assert.throws(() => validateCampaign({ ...c, treasury: "not-an-address" }));
  assert.throws(() => validateCampaign({ ...c, goalXlm: 0 }));
});

import { donationsToCsv } from "../src/lib.js";

test("donationsToCsv emits a header and one quoted row per donation", () => {
  const csv = donationsToCsv("majlis", [
    { from: "GAAA", amount: 25, txHash: "h1", createdAt: "2026-12-21T10:00:00Z" },
  ]);
  assert.equal(
    csv,
    'campaign,created_at,donor,amount_xlm,tx_hash\n"majlis","2026-12-21T10:00:00Z","GAAA","25","h1"\n',
  );
});
