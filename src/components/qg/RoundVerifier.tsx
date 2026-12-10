"use client";

import { useRef, useState } from "react";
import { decodeFunctionData, type Hex } from "viem";
import { CHAIN, explorerTx } from "@/config/brand";
import { LEDGER_ABI } from "@/lib/abi";
import { read, rpcCall } from "@/lib/client";
import { decodeBundle, entryLeaf, type Bundle } from "@/lib/qg/bundle";
import { leafHash, roundDigest } from "@/lib/qg/leaf";
import { merkleProof } from "@/lib/qg/merkle";
import { verifyRound, type Step } from "@/lib/qg/verifyRound";

type ApiRound = { round: { id: number; tx: Hex; prober: Hex }; publicKey: Hex | null; ledger: Hex };
type ChainRound = { prober: Hex; window: bigint; count: number; postedAt: bigint; root: Hex; pkHash: Hex; bundleHash: Hex };

/*
 * Verifies one anchored round in this browser. The site's server only says which transaction to read; everything that
 * matters comes from the chain through eth_call / eth_getTransactionByHash: the round struct, the bundle in the postRound
 * calldata, the contract's own roundDigest and proveLeaf answers. The ML-DSA-44 check runs here.
 */
export function RoundVerifier({ id, autoHost, compact = false }: { id: number; autoHost?: string; compact?: boolean }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [state, setState] = useState<"idle" | "running" | "ok" | "fail">("idle");
  const [error, setError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const run = async () => {
    setState("running");
    setError(null);
    setSteps([]);
    const out: Step[] = [];
    const push = (s: Step) => {
      out.push(s);
      setSteps([...out]);
    };
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    try {
      const api = (await (await fetch(`/api/round/${id}`, { cache: "no-store" })).json()) as ApiRound & { error?: string };
      if (api.error) throw new Error(api.error);
      if (!api.publicKey) throw new Error("The prober's published key was not found in the ledger's events.");
      const ledger = api.ledger;
      setTxHash(api.round.tx);
      const chainId = Number(BigInt(await rpcCall<string>("eth_chainId", [])));
      push({ id: "chain", label: `Reading ${CHAIN.name} directly`, ok: chainId === CHAIN.id, detail: `chain id ${chainId}` });
      const r = await read<ChainRound>({ to: ledger, abi: LEDGER_ABI, fn: "round", args: [BigInt(id)] });
      push({ id: "eth-call-round", label: `eth_call round(${id}) on QguardLedger`, ok: true, detail: `root ${r.root}` });
      const tx = await rpcCall<{ input: Hex; to: string | null } | null>("eth_getTransactionByHash", [api.round.tx]);
      if (!tx) throw new Error("The postRound transaction was not found on the chain.");
      const call = decodeFunctionData({ abi: LEDGER_ABI, data: tx.input });
      const args = call.args as readonly [bigint, Hex, number, Hex];
      const sameCall = call.functionName === "postRound" && tx.to?.toLowerCase() === ledger.toLowerCase() && args[1].toLowerCase() === r.root.toLowerCase() && Number(args[0]) === Number(r.window);
      push({ id: "calldata", label: "The postRound calldata carries this round", ok: sameCall, detail: `${(args[3].length - 2) / 2} bytes of bundle in transaction ${api.round.tx.slice(0, 12)}…` });
      const b = await decodeBundle(args[3]);
      setBundle(b);
      const round = { id, prober: r.prober, window: Number(r.window), count: Number(r.count), root: r.root, pkHash: r.pkHash, bundleHash: r.bundleHash };
      const v = verifyRound({ chainId: CHAIN.id, ledger, round, bundleBytes: args[3], bundle: b, publicKey: api.publicKey });
      for (const s of v.steps) push(s);
      const local = roundDigest({ chainId: CHAIN.id, ledger, prober: r.prober, window: round.window, root: r.root, count: round.count });
      const onChain = await read<Hex>({ to: ledger, abi: LEDGER_ABI, fn: "roundDigest", args: [r.prober, r.window, r.root, round.count] });
      push({ id: "eth-call-digest", label: "eth_call roundDigest(...) equals the digest signed above", ok: onChain.toLowerCase() === local.toLowerCase(), detail: onChain });
      const index = Math.max(0, autoHost ? b.entries.findIndex((e) => e.host === autoHost) : 0);
      const leaves = b.entries.map((e) => leafHash(round.window, entryLeaf(e)));
      const proof = merkleProof(leaves, index);
      const l = entryLeaf(b.entries[index]);
      const proven = await read<boolean>({ to: ledger, abi: LEDGER_ABI, fn: "proveLeaf", args: [BigInt(id), { hostHash: l.hostHash, result: l.result, modes: l.modes, group: l.group, tlsVersion: l.tlsVersion, certFp: l.certFp, checkedAt: BigInt(l.checkedAt) }, proof] });
      push({ id: "eth-call-prove", label: `eth_call proveLeaf(...) for ${b.entries[index].host}`, ok: proven === true, detail: `${proof.length} proof hashes` });
      setState(out.every((s) => s.ok) ? "ok" : "fail");
    } catch (e) {
      setError(e instanceof Error ? e.message.slice(0, 240) : "The check stopped.");
      setState("fail");
    }
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  return (
    <div ref={box} className="grid gap-4 scroll-mt-24" data-testid="round-verifier">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="qg-pill solid" onClick={run} disabled={state === "running"} data-testid="verify-round">
          {state === "running" ? <span className="qg-spinner" /> : null}
          {state === "idle" ? `Verify round #${id} in this browser` : state === "running" ? "Checking…" : `Check round #${id} again`}
        </button>
        {state === "ok" ? <span className="qg-chip green" data-testid="verify-ok">All {steps.length} checks passed</span> : null}
        {state === "fail" ? <span className="qg-chip red" data-testid="verify-fail">A check failed</span> : null}
      </div>
      {steps.length || error ? (
        <ol className="grid gap-2" aria-live="polite">
          {steps.map((s) => (
            <li key={s.id} className="flex gap-3 rounded-xl border border-line bg-coal px-4 py-3" data-step={s.id} data-ok={s.ok}>
              <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${s.ok ? "bg-lime" : "bg-ember"}`} />
              <span className="min-w-0">
                <span className="block text-[14.5px]">{s.label}</span>
                {!compact ? <span className="qg-mono block text-[12px] text-faint [overflow-wrap:anywhere]">{s.detail}</span> : null}
              </span>
            </li>
          ))}
          {error ? <li className="qg-alert">{error}</li> : null}
        </ol>
      ) : null}
      {bundle && !compact ? (
        <p className="text-[13px] text-faint">
          Bundle from the prober&apos;s stated location &ldquo;{bundle.vantage}&rdquo; · {bundle.software}
          {txHash ? (
            <>
              {" "}·{" "}
              <a className="qg-link" href={explorerTx(txHash)} target="_blank" rel="noreferrer">
                postRound transaction
              </a>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
