import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { readBoard } from "@/lib/server/board";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/* GET /api/board[?window=<day number>] — the newest day's anchored results per host, read from QguardLedger. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "board", 30, 600))) return tooMany();
  const w = new URL(request.url).searchParams.get("window");
  const board = await readBoard(w && /^\d{1,7}$/.test(w) ? Number(w) : undefined);
  return ok(board, 30);
}
