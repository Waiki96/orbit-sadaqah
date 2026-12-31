// Pure, dependency-free domain logic for OrbitSadaqah.
// Kept separate from network code so every rule is unit-testable offline.

export const MEMO_PREFIX = "OSD:";
const CAMPAIGN_ID_RE = /^[a-z0-9][a-z0-9-]{0,19}$/;

/** A campaign id is a short slug that must fit a Stellar text memo (28 bytes). */
export function isValidCampaignId(id) {
  return typeof id === "string" && CAMPAIGN_ID_RE.test(id);
}

/** Encode a campaign id into the memo attached to a donation payment. */
export function encodeMemo(campaignId) {
  if (!isValidCampaignId(campaignId)) {
    throw new Error(`invalid campaign id: ${campaignId}`);
  }
  const memo = MEMO_PREFIX + campaignId;
  if (Buffer.byteLength(memo, "utf8") > 28) throw new Error("memo too long");
  return memo;
}

/** Decode a memo back to a campaign id, or null if it is not one of ours. */
export function decodeMemo(memo) {
  if (typeof memo !== "string" || !memo.startsWith(MEMO_PREFIX)) return null;
  const id = memo.slice(MEMO_PREFIX.length);
  return isValidCampaignId(id) ? id : null;
}

/**
 * Parse a user-entered XLM amount into a canonical decimal string.
 * Stellar amounts allow at most 7 decimal places and must be > 0.
 */
export function parseAmount(input) {
  if (typeof input === "number") input = String(input);
  if (typeof input !== "string") throw new Error("amount must be a string");
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,7})?$/.test(trimmed)) {
    throw new Error(`invalid amount: ${input}`);
  }
  const value = Number(trimmed);
  if (!(value > 0)) throw new Error("amount must be greater than zero");
  if (value > 1_000_000) throw new Error("amount exceeds demo limit");
  // Canonical form: strip trailing zeros in the fraction.
  return trimmed.includes(".")
    ? trimmed.replace(/0+$/, "").replace(/\.$/, "")
    : trimmed;
}

/** Shorten a Stellar address for display: GABC…WXYZ */
export function truncateAddress(address) {
  if (typeof address !== "string" || address.length < 12) return address ?? "";
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Aggregate raw donation records for one campaign.
 * Records: { from, amount, memo, txHash, createdAt }
 * Only records whose memo decodes to this campaign are counted, so a single
 * treasury account can host many campaigns without mixing funds in reports.
 */
export function aggregateDonations(records, campaignId, goalXlm) {
  const donations = records
    .filter((r) => decodeMemo(r.memo) === campaignId)
    .map((r) => ({
      from: r.from,
      fromShort: truncateAddress(r.from),
      amount: Number(r.amount),
      txHash: r.txHash,
      createdAt: r.createdAt,
    }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const totalRaised = donations.reduce((sum, d) => sum + d.amount, 0);
  const uniqueDonors = new Set(donations.map((d) => d.from)).size;
  const goal = Number(goalXlm) || 0;
  const progressPercent =
    goal > 0 ? Math.min(100, Math.round((totalRaised / goal) * 1000) / 10) : 0;

  return {
    campaignId,
    goalXlm: goal,
    totalRaised: Math.round(totalRaised * 1e7) / 1e7,
    donationCount: donations.length,
    uniqueDonors,
    progressPercent,
    donations,
  };
}

/** Validate a campaign definition from campaigns.json. */
export function validateCampaign(c) {
  if (!c || typeof c !== "object") throw new Error("campaign must be an object");
  if (!isValidCampaignId(c.id)) throw new Error(`invalid campaign id: ${c.id}`);
  if (!c.title || typeof c.title !== "string") throw new Error("campaign needs a title");
  parseAmount(String(c.goalXlm));
  if (!/^G[A-Z2-7]{55}$/.test(c.treasury ?? "")) {
    throw new Error(`campaign ${c.id} has an invalid treasury address`);
  }
  return c;
}

/** Render one campaign's donations as CSV for committee/auditor records. */
export function donationsToCsv(campaignId, donations) {
  const esc = (v) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = donations.map((d) =>
    [campaignId, d.createdAt, d.from, d.amount, d.txHash].map(esc).join(","),
  );
  return ["campaign,created_at,donor,amount_xlm,tx_hash", ...rows].join("\n") + "\n";
}
