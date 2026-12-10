import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { ledgerState, roundBundle } from "@/lib/server/ledger";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/*
 * GET /api/round/<id> — one anchored round: its on-chain fields, the bundle bytes read from the postRound calldata (already
 * checked against the anchored keccak256) and the prober's published ML-DSA-44 key. A visitor's browser does not have to
 * trust this answer: /round/<id> re-reads the round and runs the checks itself.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await allowPublic(getStore(), request, "round", 30, 600))) return tooMany();
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "A round number is a positive integer." }, { status: 400 });
  const s = await ledgerState();
  if (!s.deployed) return NextResponse.json({ error: "QguardLedger is not deployed yet." }, { status: 404 });
  const r = s.rounds.find((x) => x.id === Number(id));
  if (!r) return NextResponse.json({ error: "No round with that number has been read from the chain." }, { status: 404 });
  const b = await roundBundle(r).catch(() => null);
  const p = s.probers.find((x) => x.address === r.prober) ?? null;
  return ok({ round: r, prober: p, publicKey: s.keys[r.pkHash.toLowerCase()] ?? null, bundleBytes: b?.bytes ?? null, bundle: b?.bundle ?? null, ledger: s.ledger }, 60);
}
