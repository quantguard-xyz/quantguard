// Single place to change project identity. Everything on the site reads from here.
// To publish the real token contract address, replace the value of CA below. The header pill, the footer, the token page
// and every explorer link derive from it. Anything that is not a 0x + 40 hex address is treated as "not launched yet" (TOKEN.isLive false).

/** Contract address of $QGUARD on Robinhood Chain (published by the owner 13 Dec 2026; on chain: name QuantGuard, symbol QGUARD, 18 decimals). */
const CA: string = "0x940fe8e2f1b00b49be73e90364a1ce997d96415e";

/**
 * True once the domain points at this deployment. While false, the production *.vercel.app host is served as is (kept
 * out of search with noindex) instead of redirecting to a domain that does not serve the site.
 * 11 Dec 2026: quantguard.xyz serves this site (self-hosted on Coolify behind a CDN proxy), so true.
 */
export const DOMAIN_LIVE = true;

export const isAddress = (v: string): v is `0x${string}` => /^0x[0-9a-fA-F]{40}$/.test(v);

const NAME = "QuantGuard";
/** Short name for the nav and tight spaces. */
const SHORT = "QuantGuard";
const SLUG = "quantguard";
/** Shown upper case everywhere. The only place the ticker is written. */
const TICKER = "QGUARD";
const DOMAIN = "quantguard.xyz";
/** X account of the project (owner, 11 Dec 2026). Empty would hide every X link, twitter:site and sameAs. */
const X_HANDLE: string = "quantguard_xyz";

export const BRAND = {
  name: NAME,
  short: SHORT,
  slug: SLUG,
  ticker: TICKER,
  symbol: `$${TICKER}`,
  domain: DOMAIN,
  url: `https://${DOMAIN}`,
  /** Token name as the owner wrote it ("quantguard"), shown with the brand's capitals. */
  tokenName: "QuantGuard",
  slogan: "Does the RPC, explorer or dapp you use on Robinhood Chain protect its traffic with post-quantum key exchange?",
  /** Static fallback, true in every state. The home hero and llms.txt show the on-chain-state version (lib/statusCopy.ts). */
  tagline: "QuantGuard checks it live. Daily board rounds go into QguardLedger on Robinhood Chain as probers post them; /rounds shows how many exist.",
  category: "Post-quantum key exchange checks for Robinhood Chain hosts",
  chainName: "Robinhood Chain",
  description: `${NAME} checks whether a host completes a TLS 1.3 handshake with hybrid post-quantum key exchange (X25519MLKEM768, which pairs X25519 with ML-KEM-768 from NIST FIPS 203). Type any public host for a live check from our server. Once its daily runs start, the team's prober checks the public hosts people use with Robinhood Chain that are on the board, signs the results with ML-DSA-44 (NIST FIPS 204) and anchors their Merkle root in the QguardLedger contract, so anyone can check a round in the browser without trusting this site to read it. That proves the round file is the one the prober signed and anchored, unchanged, not that the handshakes happened as reported: that rests on the prober, and the first prober is the team's own. A result describes what one server negotiated with one client at one moment; it is not a security guarantee.`,
  x: X_HANDLE ? `https://x.com/${X_HANDLE}` : "",
  hasX: X_HANDLE.length > 0,
  xHandle: X_HANDLE ? `@${X_HANDLE}` : "",
  // Public source repository: not created yet (hidden until it exists).
  github: "https://github.com/quantguard-xyz/quantguard", // public repository (MIT), named by the owner 11 Dec 2026
  ca: CA,
} as const;

/**
 * What a verified round proves and what it does not. Shown wherever the site says a round can be checked without
 * trusting this site (home, docs, llms.txt, README).
 */
export const PROBER_TRUST_NOTE =
  "The signature and the Merkle root prove the round file is the one this prober signed and anchored, unchanged. They do not prove the handshakes happened as reported: that still rests on the prober, and the first prober is the team's own.";

/** Why ML-DSA-44 is used, without claiming more than it gives. */
export const LEDGER_ECDSA_NOTE =
  "QguardLedger transactions are ordinary ECDSA transactions; ML-DSA-44 signs the round file so it can be checked apart from the chain. The ledger itself is not post-quantum.";

/** The one way the site describes the board's scope (count + kind of host). */
export const boardScope = (count: number) => `${count} public hosts people use with Robinhood Chain`;

/** True once BRAND.github points at an actual repository, not the bare host. */
export const hasGithub = /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(BRAND.github);

// Public endpoints are the default. An operator can point the site at a private RPC with ROBINHOOD_RPC_URL
// (server) / NEXT_PUBLIC_ROBINHOOD_RPC_URL (browser). Both are optional.
const PUBLIC_RPC = "https://rpc.mainnet.chain.robinhood.com";

export const CHAIN = {
  id: 4663,
  hex: "0x1237",
  name: "Robinhood Chain",
  nativeSymbol: "ETH",
  decimals: 18,
  publicRpc: PUBLIC_RPC,
  rpc: process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || PUBLIC_RPC,
  /** Second public endpoint, used for reads only when the first one fails. */
  fallbackRpc: "https://robinhood-rpc.publicnode.com",
  /** Third read endpoint for server code (some networks intercept the official host). */
  spareRpc: "https://robinhood.drpc.org",
  explorer: "https://robinhoodchain.blockscout.com",
} as const;

/** wallet_addEthereumChain parameters, used when the wallet does not know the chain yet (error 4902). */
export function addChainParams() {
  return {
    chainId: CHAIN.hex,
    chainName: CHAIN.name,
    rpcUrls: [CHAIN.publicRpc],
    blockExplorerUrls: [CHAIN.explorer],
    nativeCurrency: { name: "Ether", symbol: CHAIN.nativeSymbol, decimals: CHAIN.decimals },
  };
}

/** RPC for server code: the private endpoint when set, else the public one. */
export function serverRpc() {
  return process.env.ROBINHOOD_RPC_URL || process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || PUBLIC_RPC;
}

export const TOKEN = {
  get isLive() {
    return isAddress(BRAND.ca);
  },
  get explorerUrl() {
    return isAddress(BRAND.ca) ? explorerToken(BRAND.ca) : null;
  },
};

export function explorerAddress(address: string) {
  return `${CHAIN.explorer}/address/${address}`;
}
export function explorerToken(address: string) {
  return `${CHAIN.explorer}/token/${address}`;
}
export function explorerTx(hash: string) {
  return `${CHAIN.explorer}/tx/${hash}`;
}
export function shortAddress(address: string, head = 6, tail = 4) {
  if (address.length <= head + tail + 2) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

/**
 * Chart links: DEXTools only. Robinhood Chain is listed there under the chain slug "robinhood".
 */
export const DEXTOOLS_CHAIN = "robinhood";
export function chartUrl(address: string): string | null {
  return isAddress(address) ? `https://www.dextools.io/app/en/${DEXTOOLS_CHAIN}/pair-explorer/${address.toLowerCase()}` : null;
}

/**
 * Where $QGUARD trades: Pons on Robinhood Chain. The buy button opens the token's Pons page once CA is a real address; before
 * that it opened the launchpad home and said "At launch".
 * QuantGuard never needs the token: checks, the board and round verification are free.
 */
export const LAUNCHPAD = {
  name: "Pons",
  home: "https://ponsfamily.com/launchpad",
  tokenUrl: (address: string) => `https://ponsfamily.com/launchpad/${address.toLowerCase()}`,
} as const;

export function buyUrl(): string {
  return isAddress(BRAND.ca) ? LAUNCHPAD.tokenUrl(BRAND.ca) : LAUNCHPAD.home;
}
