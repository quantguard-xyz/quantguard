import { NextResponse } from "next/server";
import { clientIp } from "@/lib/netkey";
import { spend } from "@/lib/ratelimit";
import { getStore } from "@/lib/server/store";
import { liveCheck } from "@/lib/server/livecheck";
import { boardStatus } from "@/lib/server/status";
import { statusCopy } from "@/lib/statusCopy";
import { BOARD_HOSTS } from "@/config/hosts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/*
 * GET /api/check?host=<name> — a live TLS key-exchange check of one public host on port 443, run from this server.
 * Not written on chain. Limits: 5 per minute and 40 per day per network (IPv6 per /64, plus a /24 or /48 aggregate),
 * and at most 60 fresh checks per minute for the whole site. A cached answer (10 minutes per host) costs no handshake.
 */
const noStore = { "cache-control": "no-store" };

export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = url.searchParams.get("host") ?? "";
  const store = getStore();
  const ip = clientIp(request);
  if (!(await spend(store, "check", ip, 1, 5, 60, { aggregate: true }))) return NextResponse.json({ error: "Five checks per minute from one network. Wait a moment." }, { status: 429, headers: noStore });
  if (!(await spend(store, "check-day", ip, 1, 40, 86_400, { aggregate: true }))) return NextResponse.json({ error: "Forty checks per day from one network. The board stays open." }, { status: 429, headers: noStore });
  const out = await liveCheck(host, store, () => spend(store, "check-site", "all", 1, 60, 60));
  if ("refused" in out) return NextResponse.json({ error: out.refused }, { status: out.status, headers: noStore });
  const note = statusCopy(await boardStatus(), BOARD_HOSTS.length).checkNote;
  return NextResponse.json({ ...out, onChain: false, note }, { headers: noStore });
}
