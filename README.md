# QuantGuard

QuantGuard tells you whether a host you use with Robinhood Chain (an RPC, an explorer, a dapp, a data site) completes a TLS 1.3 handshake with hybrid post-quantum key exchange, X25519MLKEM768, which pairs X25519 with ML-KEM-768 from NIST FIPS 203. Traffic protected only by classical key exchange could be opened later by anyone who recorded it, if a large enough quantum computer is ever built. QuantGuard runs real handshakes against the host and shows what it accepted. For a fixed board of 22 public hosts people use with Robinhood Chain, a registered prober is built to check every host once a day, sign the results with ML-DSA-44 (NIST FIPS 204) and anchor their Merkle root in a contract, so anyone can check a round without trusting the site. The contract is live; no prober is registered and no round has been posted yet, so the daily rounds start once the team's prober is registered. The signature and the Merkle root prove the round file is the one this prober signed and anchored, unchanged. They do not prove the handshakes happened as reported: that still rests on the prober, and the first prober is the team's own. QguardLedger transactions are ordinary ECDSA transactions; ML-DSA-44 signs the round file so it can be checked apart from the chain. The ledger itself is not post-quantum.

Does the RPC, explorer or dapp you use on Robinhood Chain protect its traffic with post-quantum key exchange? QuantGuard checks it live. QguardLedger is live on Robinhood Chain; the daily board rounds start once the team's prober is registered.

## Read this before anything else

This repository is the working code behind https://quantguard.xyz.

- **The live check runs today.** Any public host name, port 443, three handshakes from the site's server: hybrid only, classical only, browser-like. Only a TLS ClientHello is sent; no HTTP request. Its result is shown to the visitor and is not written on chain.
- **The contract is deployed, with no rounds yet.** `QguardLedger` is live on Robinhood Chain at `0x8cc27f38717adf87e3bfc24b9c570d83301f5864` (source verified on the explorer, creation code checked with `npm run verify-deployment`). No prober is registered and no round has been posted, so the board has no anchored results yet.
- **The prober is built and tested, not running on mainnet yet.** It has not registered or posted a round. The first prober will be the team's own, so until someone else registers one the board depends on the team; anyone can register a second prober with a bond.
- **Planned, not built:** checks over QUIC / HTTP/3, post-quantum certificates, token features (Concept).
- **What nothing here claims:** a green result is not a security guarantee. It means one handshake from one place at one moment used the hybrid group. Certificates and signatures on the web are still classical; only the key exchange is checked. $QGUARD has no promised value.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages and API routes (Next.js App Router): `/check`, `/board`, `/rounds`, `/round/[id]`, `/docs`, `/about-probe`, `/evidence`, `/token`, `/roadmap`, `/api/*`. |
| `src/components/` | Interface components, the wallet dialog and the in-browser round verifier. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed address, team probers), `hosts.ts` (the board list and the opt-out list). |
| `src/lib/probe/` | Host name rules, public-address guard, DNS-over-HTTPS resolver, the three TLS handshakes and the check. |
| `src/lib/qg/` | Leaf and digest encoding, Merkle tree, round file (bundle), round building and verification. |
| `src/lib/` | Chain reads, the RPC relay, rate limits and their tests. |
| `prober/` | The daily prober (Node script) and its key generator. |
| `contracts/` | `QguardLedger` (`src/`) and Foundry tests (`test/`). |
| `scripts/` | `verify-deployment`, the contract artifact builder, fixtures and a local deploy script. |
| `public/` | Static images and icons. |

## Run the tests

Node.js 24 (the live check needs OpenSSL 3.5 or newer, which Node 22.20+ and 24.5+ include).

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
```

The fork test runs only when `QGUARD_FORK_URL` points at a Robinhood Chain RPC.

### What was checked for this snapshot

10 and 11 Dec 2026 (UTC), Node.js 25.8.2 with OpenSSL 3.6.3, forge 1.5.1, solc 0.8.30:

- `npm run typecheck`: exit 0.
- `npm test` (11 Dec): 53 pass, 0 fail (host input rules, address guard, resolver pinning, loopback TLS servers for each result colour, NIST ACVP ML-DSA-44 keyGen 25/25 and sigVer 15/15, Merkle, bundle, round verification with tamper cases, relay, rate limits, prober keys).
- `forge test`: 34 passed, 0 failed: 28 unit and fuzz tests, 3 invariants (rounds, round index, bonds equal balance), 2 cross-checks against the TypeScript encoding, 1 test on a fork of Robinhood Chain (deploy, bond, a 40-result round, a recorded disagreement).
- `npm run build` (11 Dec): 25 routes.
- 12 Dec: `npm run typecheck` exit 0, `npm test` 60 pass, 0 fail (adds the state-dependent board wording and the result summary group), `next build` 25 routes, browser check of the live-check result at 1440 and 390 px with no horizontal scroll.
- Browser run on a local chain (anvil, chain id 4663) with two probers posting real checks of the 22 board hosts: 10 of 10 checks passed (live check, in-browser round verification including eth_call to `round`, `roundDigest` and `proveLeaf`, board, wallet dialog, the local deploy page (since removed), layout at 360 to 1440 px, reduced motion).
- `npm run verify-deployment -- --ledger 0x8cc27f38717adf87e3bfc24b9c570d83301f5864 --tx 0x7a94a2de977071e56dda3c830923140311112952770f68d63aacc9ed4cdccd4f` (11 Dec): all checks passed (creation code equals this repository's build, 6,330 bytes; runtime 6,299 bytes; constants read back; roundCount 0).
- Not run: any prober round on Robinhood Chain mainnet (none has been posted yet).

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4962. The live check, the docs and every page work with no configuration; the board, rounds and evidence read QguardLedger at the address in `src/config/contracts.ts` (empty there means they say "not deployed yet"). Optional: `KV_REST_API_URL` + `KV_REST_API_TOKEN` (a Redis REST store; without it rate limits and the 10-minute check cache are kept per server instance) and `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters; without it WalletConnect shows "Not configured on this site yet").

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| QguardLedger | `0x8cc27f38717adf87e3bfc24b9c570d83301f5864` | [Blockscout](https://robinhoodchain.blockscout.com/address/0x8cc27f38717adf87e3bfc24b9c570d83301f5864?tab=contract) |

`QguardLedger` records probers and their daily rounds. A prober registers an ML-DSA-44 public key (1,312 bytes, emitted in full in the event; each key can belong to one address only) and locks a bond of exactly 0.005 ETH, returned in full 7 days after it retires. It may post one round per UTC day (one hour of grace after midnight): the Merkle root, the result count, and the round file itself in calldata, of which only the keccak256 is stored. `challengeRound` lets anyone record that two probers anchored different results for the same host on the same day, with both Merkle proofs checked on chain. The contract does not verify the ML-DSA-44 signature; the browser does, from data read on chain. No owner, no admin, no fee, no pause, no upgrade; it holds only the probers' bonds.

## Verify a deployment

```
npm run verify-deployment -- --ledger 0x… --tx 0x…
```

The script reads Robinhood Chain only: chain id, that the creation transaction carries exactly this repository's compiled creation code and created that address, the constants read back from the contract, and that its balance equals the sum of bonds. It prints PASS or FAIL per check. `VERIFY_RPC_URL` may point it at another RPC.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect. A wallet is only needed to send a transaction yourself (for example recording a disagreement between two probers).

## Data sources and limits

- **Live checks**: DNS over HTTPS (Google public resolver, by IP), falling back to the system resolver; every address must be public; the handshakes go to the checked address. Limits: 5 per minute and 40 per day per network (IPv6 per /64), 60 fresh checks per minute site-wide, one check per host per 10 minutes (cached).
- **Board and rounds**: QguardLedger events and `postRound` calldata, read through the official Robinhood Chain RPC with public fallbacks. Cached 30 seconds on the server; the browser verifier reads the chain itself.
- **Results can differ by region and CDN.** Each result carries its check time and the prober's stated location.
- When a source does not answer, the page says so ("could not be read") instead of showing a number.

## Token

$QGUARD is the QuantGuard token on Robinhood Chain. Contract address: `0x940fe8e2f1b00b49be73e90364a1ce997d96415e` ([Blockscout](https://robinhoodchain.blockscout.com/token/0x940fe8e2f1b00b49be73e90364a1ce997d96415e)); this is the only address, also shown on https://quantguard.xyz/token. It has no promised value. Token features (more hosts on the daily board, change alerts) are a Concept until they ship; checks and verification never need the token.

## Deploy your own

1. Import the repository into a Next.js host (preset Next.js, root `./`, Node 24). After the deploy, `/api/health` must show `runtime.offersX25519MLKEM768: true`.
2. Optional environment variables:

| Variable | What it is for | Format |
|---|---|---|
| `KV_REST_API_URL` | shared store for rate limits and the check cache | https URL |
| `KV_REST_API_TOKEN` | token for that store | opaque string |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `ROBINHOOD_RPC_URL` / `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | your own RPC for server / browser reads | https URL |

3. Contract: deploy `QguardLedger` (no constructor arguments, creation code in `src/lib/contracts/bytecode.json`) with any tool. Put `ledger`, `deployBlock` and `ledgerTx` into `src/config/contracts.ts`, then run `npm run verify-deployment`.
4. Prober: `npm run prober:keygen -- /absolute/path/prober.seed`, a gas key file (`0x` + 64 hex, mode 600) for an address holding a little more than 0.005 ETH, then `npm run prober -- --register "label"` and a daily cron of `npm run prober` with `QUANTGUARD_PROBER_SK_PATH`, `QUANTGUARD_PROBER_GAS_KEY_PATH` and `QUANTGUARD_PROBER_VANTAGE` ("city, provider"). Optional: `QUANTGUARD_RPC_URL`, `QUANTGUARD_LEDGER`, `QUANTGUARD_PROBER_STATE_DIR`. The key files are read from those paths and never printed.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The contract, the API routes (especially `/api/check` and its address guard), the prober and transaction building are in scope; wallets, RPC providers, explorers and the hosts being checked are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Shipped third-party files: Geist Sans and Geist Mono fonts (SIL Open Font License, via the `geist` npm package), wallet logos in `public/wallets/` (owned by their projects, used only to identify the wallet), and NIST ACVP ML-DSA-44 test vectors in `src/lib/qg/fixtures/` (public test data). npm dependencies keep their own licenses. The QuantGuard name, logo and artwork belong to the project and are not licensed for reuse as a brand.
