![OrbitSadaqah — Transparent Community Donations on Stellar](docs/cover.webp)

# OrbitSadaqah — Transparent Community Donations on Stellar

**Community fundraising where every donation is public by default.**

**Live demo (no install): https://waiki96.github.io/orbit-sadaqah/** — reads
the seeded testnet donations straight from Horizon in your browser.

| Verify it yourself | |
|---|---|
| Live demo | https://waiki96.github.io/orbit-sadaqah/ |
| DoraHacks build | https://dorahacks.io/build/55829 |
| Run locally | `npm install && npm start` → http://localhost:3000 |
| Unit tests | `npm test` (10 tests, offline) |
| Check every on-chain claim | `npm run verify` — re-reads [`proof.json`](proof.json) against live Horizon and fails loudly on any mismatch |
| Treasury (testnet) | [`GD5OY5OR…VPUPEI`](https://stellar.expert/explorer/testnet/account/GD5OY5ORBYUOU4L5B4XN5DCDTAA6X2MBWR2WN3IQ3HUZWLUIKEVPUPEI) |
| Audit export | `GET /api/campaigns/<campaign-id>.csv` on the local server |

All of this project — code, demo, seeded testnet donations — was built during
the Stellar Hacks: Full Orbit submission period (21–31 Dec 2026); there is no
pre-existing codebase underneath it. The only third-party dependency is
`@stellar/stellar-sdk`.

In Indonesia, a huge amount of charitable money moves through community committees —
majlis ta'lim (study halls), mosque renovations, orphan funds, disaster relief —
collected in cash or bank transfers, and reported back (if at all) as a screenshot
of a spreadsheet. Donors have to trust the committee's arithmetic.

OrbitSadaqah removes that trust step. Each campaign has a Stellar treasury account.
A donation is a normal XLM payment carrying a memo that names the campaign
(`OSD:<campaign-id>`). The public transparency page reads payments and memos
straight from Horizon and shows, per campaign: total raised, progress to goal,
donor count, and every donation with a link to the transaction on the explorer.
One treasury can host many campaigns; the memo keeps their accounting separate,
and anyone can audit the fund without asking the committee for a report.

Built for **Stellar Hacks: Full Orbit** (December 2026). Runs end-to-end on
Stellar **testnet** today.

## Who it's for

- **Community committees** (majlis, mosque, neighbourhood funds) who want to
  prove where the money is without bookkeeping software.
- **Donors** who want to verify their contribution landed and see the real total.
- **Auditors / neighbours** who just want to check — no account needed, read-only.

## Run it (one command)

Requires Node.js ≥ 18.

```bash
npm install && npm start
# -> http://localhost:3000
```

That serves the transparency page with live data from the testnet treasury below.
No build step, no database, one dependency (`@stellar/stellar-sdk`).

Optional extras:

```bash
npm test          # unit tests (memo codec, amount parsing, aggregation, CSV)
npm run verify    # verify proof.json against live testnet Horizon (read-only)
npm run seed      # create YOUR OWN testnet treasury + donors via Friendbot,
                  # send 3 sample donations, rewrite campaigns.json/proof.json

# Enable the Donate button with a funded testnet demo donor:
DEMO_DONOR_SECRET=S... npm start
```

Without `DEMO_DONOR_SECRET` the site is read-only transparency — which is the
point of the product. Donating from any Stellar wallet also works manually:
send testnet XLM to the treasury address with memo `OSD:majlis-renovation`
(or `OSD:orphan-iftar`) and it appears on the page.

## How it works

```
Donor wallet ──payment + memo "OSD:majlis-renovation"──▶ Treasury account
                                                              │
Transparency page ◀── Horizon API (payments + tx memos) ──────┘
        │
        └─ aggregate per campaign: total, donors, progress, tx links
```

- `src/lib.js` — pure domain logic: memo encode/decode, amount parsing
  (Stellar's 7-decimal rule), per-campaign aggregation. Fully unit-tested.
- `src/stellar.js` — Horizon reads (payments joined with transaction memos)
  and donation submission via `@stellar/stellar-sdk`.
- `src/server.js` — zero-framework Node HTTP server: static page +
  `GET /api/campaigns`, `GET /api/campaigns/<id>.csv` (audit export),
  `GET /healthz`, `POST /api/donate` (demo donor only).
- `campaigns.json` — campaign definitions (id, title, goal, treasury).
- `scripts/verify-proof.mjs` — read-only checker: every `proof.json` claim
  re-verified against live Horizon (recipient, donor, amount, memo).
- `scripts/seed-testnet.mjs` — reproducible testnet setup via Friendbot.
  Secret keys are written outside the repo with mode 600, never committed.

## Testnet proof (live, verifiable)

Treasury account:
[`GD5OY5ORBYUOU4L5B4XN5DCDTAA6X2MBWR2WN3IQ3HUZWLUIKEVPUPEI`](https://stellar.expert/explorer/testnet/account/GD5OY5ORBYUOU4L5B4XN5DCDTAA6X2MBWR2WN3IQ3HUZWLUIKEVPUPEI)

Seeded 21 Dec 2026 with three real testnet donations from two donor accounts:

| Campaign | Amount | Transaction |
|---|---|---|
| `majlis-renovation` | 25 XLM | [`3a0d66aa…df0d6`](https://stellar.expert/explorer/testnet/tx/3a0d66aa47f991b1afc3e83e7da356e5c7a936ec565261f8c4a7e6bd920df0d6) |
| `majlis-renovation` | 40.5 XLM | [`0fbb9714…f58758`](https://stellar.expert/explorer/testnet/tx/0fbb9714eab6d8df918fba2935ec65e23bdb4e55e6d8e2dd889d501205f58758) |
| `orphan-iftar` | 12.25 XLM | [`cfb477c2…06039`](https://stellar.expert/explorer/testnet/tx/cfb477c27825f8f77049a13e5428349f85106bd00b8f1d06c7fc031e57e06039) |

Donor accounts:
[`GCHRPHRR…J2WK`](https://stellar.expert/explorer/testnet/account/GCHRPHRR2FNSVTTDUSNOCJDIJVUES464NVATYGD6W55MZFG7IXYVJ2WK) ·
[`GDPEO4VB…Y6QN`](https://stellar.expert/explorer/testnet/account/GDPEO4VBUHUQHC6GYU37HCEMP2TYJIBXSRZIYBZKEJNMY7C2YQ2RY6QN)

Machine-readable copy: [`proof.json`](proof.json). The aggregation was verified
by reading the ledger back through Horizon after seeding
(majlis-renovation: 65.5 XLM / 2 donations / 2 donors;
orphan-iftar: 12.25 XLM / 1 donation).

## Honest limitations

- **Testnet only.** No mainnet keys, no real funds, not audited. Do not use
  this to collect real money as-is.
- The demo Donate button uses a server-side demo key for convenience; a
  production version would sign in the donor's own wallet (e.g. Freighter).
- Donor privacy is display-level (truncated addresses); the ledger itself is
  public, as with any Stellar payment.
- Campaign definitions live in a JSON file, not on-chain; the *money trail*
  is what is on-chain. A Soroban registry contract is the natural next step.
- Horizon pagination is capped at the latest 200 payments per treasury in
  this demo.

## Roadmap ideas

- Soroban campaign registry (goals, deadlines, committee multisig treasury)
- Stablecoin (USDC) donations + IDR off-ramp reporting for committees
- WhatsApp/Telegram bot: "new donation" notifications with explorer links
- Printable QR posters for the majlis wall — scan, donate, verify

## License

MIT — see [LICENSE](LICENSE).
