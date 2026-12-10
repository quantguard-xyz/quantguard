import { isIP } from "node:net";

/*
 * Public-address test used before any connection: the prober and /api/check never connect to private, loopback,
 * link-local, carrier-grade NAT, multicast, documentation or otherwise reserved addresses. IPv4-mapped and NAT64 IPv6
 * forms are unwrapped to their IPv4 address first.
 */

function v4ToInt(ip: string): number {
  return ip.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
}
const V4_BLOCKED: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const V4_RANGES = V4_BLOCKED.map(([base, bits]) => [v4ToInt(base), bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0] as const);

export function isPublicV4(ip: string): boolean {
  if (isIP(ip) !== 4) return false;
  const n = v4ToInt(ip);
  return !V4_RANGES.some(([base, mask]) => ((n & mask) >>> 0) === base);
}

/** Expand an IPv6 address to eight 16-bit groups. */
export function expandV6(ip: string): number[] | null {
  if (isIP(ip) !== 6) return null;
  let s = ip.toLowerCase();
  const pct = s.indexOf("%");
  if (pct >= 0) s = s.slice(0, pct);
  let tail: number[] = [];
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]);
    tail = [n >>> 16, n & 0xffff];
    s = s.slice(0, s.length - v4[1].length) + "0:0";
  }
  const [head, rest] = s.split("::");
  const h = head ? head.split(":").filter(Boolean) : [];
  const r = rest !== undefined ? (rest ? rest.split(":").filter(Boolean) : []) : null;
  const groups = r === null ? h : [...h, ...Array(8 - h.length - r.length).fill("0"), ...r];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => parseInt(g, 16));
  if (tail.length) {
    out[6] = tail[0];
    out[7] = tail[1];
  }
  return out;
}

export function isPublicV6(ip: string): boolean {
  const g = expandV6(ip);
  if (!g) return false;
  const all0 = g.every((x) => x === 0);
  if (all0) return false; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return false; // ::1
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return isPublicV4(`${g[6] >>> 8}.${g[6] & 255}.${g[7] >>> 8}.${g[7] & 255}`);
  }
  // NAT64 64:ff9b::/96 and 64:ff9b:1::/48: refused (they can reach internal IPv4 through a translator).
  if (g[0] === 0x64 && g[1] === 0xff9b) return false;
  if ((g[0] & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return false; // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return false; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false; // discard-only 100::/64
  if (g[0] === 0x2001 && g[1] < 0x0200) return false; // 2001::/23 IETF protocol assignments (Teredo, ORCHID, ...)
  if (g[0] === 0x2002) return false; // 6to4 (embeds arbitrary IPv4)
  // Global unicast is 2000::/3.
  return (g[0] & 0xe000) === 0x2000;
}

export function isPublicIp(ip: string): boolean {
  const v = isIP(ip);
  return v === 4 ? isPublicV4(ip) : v === 6 ? isPublicV6(ip) : false;
}
