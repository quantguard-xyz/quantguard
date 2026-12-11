import { isAddress } from "@/config/brand";

/*
 * Deployed addresses on Robinhood Chain 4663 (deployed by the owner and checked with `npm run verify-deployment`). This is
 * the one place the addresses live.
 */
const DEPLOYED = {
  /** QguardLedger on Robinhood Chain 4663. */
  ledger: "0x8cc27f38717adf87e3bfc24b9c570d83301f5864" as string,
  /** Robinhood Chain block of the deployment (from the receipt): log scans start here. */
  deployBlock: 135624079,
  /** Creation transaction (verify-deployment, explorer kit). */
  ledgerTx: "0x7a94a2de977071e56dda3c830923140311112952770f68d63aacc9ed4cdccd4f",
};

/*
 * Local test chain only (end-to-end runs): when the build's RPC is a 127.0.0.1 anvil node, addresses may come from
 * NEXT_PUBLIC_QGUARD_LOCAL_* instead. Any other RPC ignores these variables, so a public build always uses DEPLOYED.
 */
const LOCAL_CHAIN = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL ?? "");
const LOCAL = LOCAL_CHAIN && process.env.NEXT_PUBLIC_QGUARD_LOCAL_LEDGER
  ? { ledger: process.env.NEXT_PUBLIC_QGUARD_LOCAL_LEDGER, deployBlock: Number(process.env.NEXT_PUBLIC_QGUARD_LOCAL_BLOCK ?? 0), ledgerTx: "" }
  : null;

export const CONTRACTS = LOCAL ?? DEPLOYED;

export const CONTRACT_NAME = "QguardLedger";
export const ledgerLive = () => isAddress(CONTRACTS.ledger) && CONTRACTS.deployBlock > 0;

/** Values fixed in the contract (constants), repeated here for copy; /evidence reads them back from the chain. */
export const LEDGER_RULES = { bondEth: "0.005", bondWei: 5_000_000_000_000_000n, bondDelayDays: 7, windowSec: 86_400, graceSec: 3_600, maxCount: 512, maxBundleBytes: 48 * 1024 } as const;

/**
 * Probers run by the QuantGuard team (EVM address of the operator). Filled in after registration. Every other registered
 * prober is shown as an outside prober. The team's second prober, if any, is still the team's: it is labelled so and never
 * counted as independent.
 */
export const TEAM_PROBERS: { address: string; label: string; vantage: string }[] = [];

/**
 * Team transactions shown on /evidence that events do not reveal (for example a refused call). Filled in after each is
 * sent; the page reads every hash's receipt from the chain and shows its real status and gas.
 */
export const EVIDENCE_TXS: { hash: string; label: string; reason: string }[] = [];
