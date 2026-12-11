import { CHAIN } from "@/config/brand";
import { CONTRACTS, ledgerLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { memo, rpcBatch } from "@/lib/server/chainread";
import { ledgerState } from "@/lib/server/ledger";
import { runtimeInfo } from "@/lib/server/livecheck";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 20;

// One probe at a time, answer kept 15 s: health checks cannot multiply RPC calls.
const probe = memo(15_000, async () => {
  const r = await rpcBatch<string>([{ method: "eth_chainId", params: [] }, { method: "eth_blockNumber", params: [] }]);
  return { chainId: typeof r[0] === "string" ? Number(BigInt(r[0])) : null, block: typeof r[1] === "string" ? Number(BigInt(r[1])) : null };
});

/*
 * GET /api/health: chain reachability, whether the ledger is deployed, the newest anchored round, and the server's TLS
 * runtime (Node + OpenSSL). The live checker needs a runtime that can offer X25519MLKEM768 (OpenSSL 3.5+).
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "health", 30, 600))) return tooMany();
  const p = await probe("h").catch(() => ({ chainId: null, block: null }));
  const s = ledgerLive() ? await ledgerState() : null;
  const rt = runtimeInfo();
  return ok(
    {
      ok: p.chainId === CHAIN.id,
      chainId: p.chainId,
      expectedChainId: CHAIN.id,
      latestBlock: p.block,
      ledgerDeployed: ledgerLive(),
      ledger: CONTRACTS.ledger || null,
      latestRound: s?.rounds[0]?.id ?? null,
      liveCheck: rt.hybrid,
      runtime: { node: rt.node, openssl: rt.openssl, offersX25519MLKEM768: rt.hybrid },
      commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.SOURCE_COMMIT || process.env.NEXT_PUBLIC_COMMIT || null,
      proof: "/api/proof",
    },
    10,
  );
}
