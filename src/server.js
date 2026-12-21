// OrbitSadaqah demo server — zero-framework Node http server.
//   npm start            -> http://localhost:3000
// Optional env: PORT, DEMO_DONOR_SECRET (testnet secret of a funded demo
// donor; enables the "Donate" button). Without it the site is read-only
// transparency, which is the point of the product.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { aggregateDonations, validateCampaign, parseAmount } from "./lib.js";
import { fetchDonationRecords, sendDonation, EXPLORER_TX } from "./stellar.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const campaigns = JSON.parse(
  await readFile(path.join(root, "..", "campaigns.json"), "utf8"),
).map(validateCampaign);

const port = Number(process.env.PORT ?? 3000);
const demoSecret = process.env.DEMO_DONOR_SECRET ?? null;

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function campaignView(campaign) {
  const records = await fetchDonationRecords(campaign.treasury);
  const agg = aggregateDonations(records, campaign.id, campaign.goalXlm);
  return {
    ...campaign,
    ...agg,
    donations: agg.donations.map((d) => ({
      ...d,
      explorerUrl: EXPLORER_TX + d.txHash,
    })),
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const html = await readFile(path.join(root, "..", "public", "index.html"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (url.pathname === "/api/campaigns" && req.method === "GET") {
      const views = [];
      for (const c of campaigns) views.push(await campaignView(c));
      return json(res, 200, { network: "testnet", demoDonateEnabled: !!demoSecret, campaigns: views });
    }

    if (url.pathname === "/api/donate" && req.method === "POST") {
      if (!demoSecret) {
        return json(res, 403, {
          error:
            "Demo donating is disabled. Restart with DEMO_DONOR_SECRET set to a funded testnet secret, or run `npm run seed` to create one.",
        });
      }
      let body = "";
      for await (const chunk of req) body += chunk;
      const { campaignId, amount } = JSON.parse(body || "{}");
      const campaign = campaigns.find((c) => c.id === campaignId);
      if (!campaign) return json(res, 404, { error: "unknown campaign" });
      const result = await sendDonation({
        donorSecret: demoSecret,
        treasury: campaign.treasury,
        campaignId,
        amount: parseAmount(amount),
      });
      return json(res, 200, { ...result, explorerUrl: EXPLORER_TX + result.hash });
    }

    return json(res, 404, { error: "not found" });
  } catch (err) {
    return json(res, 500, { error: String(err.message ?? err) });
  }
});

server.listen(port, () => {
  console.log(`OrbitSadaqah (Stellar testnet) listening on http://localhost:${port}`);
  console.log(`Demo donate: ${demoSecret ? "enabled" : "disabled (read-only transparency)"}`);
});
