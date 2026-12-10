import { BRAND, DOMAIN_LIVE } from "@/config/brand";

/**
 * One-click hosts for the live checker. The site's own domain is offered only once it serves this site
 * (DOMAIN_LIVE); before that a click on it could only fail, so the fallback host takes its place.
 */
export function quickHostsFor(domainLive: boolean, domain: string, rest: string[], fallback?: string): string[] {
  const first = domainLive ? domain : fallback;
  const list = first ? [first, ...rest] : [...rest];
  return list.filter((h, i) => list.indexOf(h) === i && (domainLive || h !== domain));
}

export function quickHosts(rest: string[], fallback?: string): string[] {
  return quickHostsFor(DOMAIN_LIVE, BRAND.domain, rest, fallback);
}
