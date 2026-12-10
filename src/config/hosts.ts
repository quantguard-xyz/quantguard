/*
 * The board list: public hosts people use with Robinhood Chain, checked once a day by the team's prober and anchored in
 * QguardLedger. Every host here was resolved and handshaken from a real check on 10 Dec 2026 (see
 * referensi/REVIEW.txt). The list holds only hosts that serve Robinhood Chain users; it is not padded to reach a number.
 * Hosts that asked not to be checked go in OPT_OUT (the live checker refuses them too).
 */

export type HostCategory = "rpc" | "explorer" | "official" | "app" | "data" | "testnet" | "this-site";

export type BoardHost = { host: string; category: HostCategory; what: string };

export const CATEGORY_LABEL: Record<HostCategory, string> = {
  rpc: "RPC",
  explorer: "Explorer",
  official: "Official site",
  app: "App",
  data: "Data & charts",
  testnet: "Testnet",
  "this-site": "This site",
};

export const BOARD_HOSTS: BoardHost[] = [
  { host: "rpc.mainnet.chain.robinhood.com", category: "rpc", what: "Official mainnet RPC" },
  { host: "feed.mainnet.chain.robinhood.com", category: "rpc", what: "Endpoint on the official chain domain (feed)" },
  { host: "robinhood-rpc.publicnode.com", category: "rpc", what: "Public RPC provider endpoint" },
  { host: "robinhood.drpc.org", category: "rpc", what: "Public RPC provider endpoint" },
  { host: "robinhood-mainnet.infura.io", category: "rpc", what: "RPC provider endpoint used by wallet network presets" },
  { host: "robinhoodchain.blockscout.com", category: "explorer", what: "Block explorer" },
  { host: "robin.etherscan.io", category: "explorer", what: "Block explorer" },
  { host: "robinhood.com", category: "official", what: "Official site with the chain pages" },
  { host: "docs.robinhood.com", category: "official", what: "Official documentation" },
  { host: "ponsfamily.com", category: "app", what: "Token launchpad on Robinhood Chain" },
  { host: "www.ponsfamily.com", category: "app", what: "Token launchpad on Robinhood Chain (www)" },
  { host: "api.rh.lighter.xyz", category: "app", what: "Perpetuals venue API for Robinhood Chain" },
  { host: "app.morpho.org", category: "app", what: "Lending app with Robinhood Chain markets" },
  { host: "api.morpho.org", category: "app", what: "Lending API with Robinhood Chain markets" },
  { host: "data.chain.link", category: "data", what: "Oracle feed pages for Robinhood Chain feeds" },
  { host: "www.dextools.io", category: "data", what: "Charts for Robinhood Chain pairs" },
  { host: "dexscreener.com", category: "data", what: "Charts for Robinhood Chain pairs" },
  { host: "api.dexscreener.com", category: "data", what: "Pair data API" },
  { host: "rpc.testnet.chain.robinhood.com", category: "testnet", what: "Official testnet RPC" },
  { host: "explorer.testnet.chain.robinhood.com", category: "testnet", what: "Official testnet explorer" },
  { host: "faucet.testnet.chain.robinhood.com", category: "testnet", what: "Official testnet faucet" },
  { host: "quantguard.xyz", category: "this-site", what: "This site" },
];

/** Hosts whose operators asked not to be checked. The live checker and the prober skip them. */
export const OPT_OUT: string[] = [];

export const boardHost = (host: string) => BOARD_HOSTS.find((h) => h.host === host.toLowerCase());
