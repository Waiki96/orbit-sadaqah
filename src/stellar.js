// Stellar testnet integration: read donations from Horizon, send donations.
import {
  Horizon,
  Keypair,
  TransactionBuilder,
  Networks,
  Operation,
  Asset,
  Memo,
  BASE_FEE,
} from "@stellar/stellar-sdk";
import { encodeMemo, parseAmount } from "./lib.js";

export const HORIZON_URL =
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";
export const EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx/";
export const EXPLORER_ACCOUNT =
  "https://stellar.expert/explorer/testnet/account/";

const server = new Horizon.Server(HORIZON_URL);

/**
 * Fetch every native-XLM payment received by the treasury account and join
 * each with its transaction memo. The memo is what attributes a payment to a
 * campaign, so both resources are needed.
 */
export async function fetchDonationRecords(treasuryAddress, limit = 200) {
  const payments = await server
    .payments()
    .forAccount(treasuryAddress)
    .limit(limit)
    .order("desc")
    .call();

  const incoming = payments.records.filter(
    (p) =>
      p.type === "payment" &&
      p.asset_type === "native" &&
      p.to === treasuryAddress,
  );
  // Join memos in parallel; sequential awaits made the page crawl as
  // donation count grew.
  return Promise.all(
    incoming.map(async (p) => {
      const tx = await p.transaction();
      return {
        from: p.from,
        amount: p.amount,
        memo: tx.memo_type === "text" ? tx.memo : null,
        txHash: p.transaction_hash,
        createdAt: p.created_at,
      };
    }),
  );
}

/** Send a testnet donation from a donor keypair to a campaign treasury. */
export async function sendDonation({ donorSecret, treasury, campaignId, amount }) {
  const donor = Keypair.fromSecret(donorSecret);
  const account = await server.loadAccount(donor.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.payment({
        destination: treasury,
        asset: Asset.native(),
        amount: parseAmount(amount),
      }),
    )
    .addMemo(Memo.text(encodeMemo(campaignId)))
    .setTimeout(120)
    .build();
  tx.sign(donor);
  const result = await server.submitTransaction(tx);
  return { hash: result.hash, donor: donor.publicKey() };
}

/** Fund a fresh testnet account via Friendbot (testnet only, free). */
export async function fundWithFriendbot(publicKey) {
  const res = await fetch(
    `https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`,
  );
  if (!res.ok) throw new Error(`Friendbot failed: HTTP ${res.status}`);
  return res.json();
}

export async function accountExists(publicKey) {
  try {
    await server.loadAccount(publicKey);
    return true;
  } catch {
    return false;
  }
}
