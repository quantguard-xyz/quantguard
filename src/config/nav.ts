export const NAV = [
  { href: "/check", label: "Check a host" },
  { href: "/board", label: "Board" },
  { href: "/rounds", label: "Rounds" },
  { href: "/docs", label: "Docs" },
  { href: "/evidence", label: "Evidence" },
  { href: "/token", label: "Token" },
] as const;

/** Public routes for the sitemap. */
export const ROUTES = ["/", "/check", "/board", "/rounds", "/docs", "/about-probe", "/evidence", "/token", "/roadmap"];
