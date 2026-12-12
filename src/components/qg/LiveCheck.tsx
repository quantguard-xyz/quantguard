"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { boardHost } from "@/config/hosts";
import { groupName, tlsName } from "@/lib/qg/leaf";
import type { BundleEntry, ModeOutcome } from "@/lib/qg/bundle";
import { useJson } from "@/lib/useJson";
import { ResultChip } from "@/components/qg/Result";
import { noRoundLine, summaryGroup } from "@/lib/statusCopy";

type Ok = { ok: true; entry: BundleEntry; addresses: string[]; resolvedVia: string; cached: boolean; at: number; vantage: string };
type Refused = { ok: false; host: string; reason: string; stage: string; at: number };
type Health = { liveCheck: boolean; latestRound: number | null; ledgerDeployed: boolean; runtime?: { openssl: string } };

const MODES: { key: keyof BundleEntry["detail"]; title: string; offer: string }[] = [
  { key: "hybridOnly", title: "Hybrid only", offer: "offers X25519MLKEM768 alone, TLS 1.3" },
  { key: "classicalOnly", title: "Classical only", offer: "offers X25519, P-256, P-384, TLS 1.3" },
  { key: "browserLike", title: "Browser-like", offer: "offers all four, TLS 1.2 or 1.3" },
];

/** Pre-filled in the input so the first click on "Check live" runs a real check. */
const DEFAULT_HOST = "rpc.mainnet.chain.robinhood.com";

const time = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19) + " UTC";

function ModeRow({ title, offer, m }: { title: string; offer: string; m: ModeOutcome }) {
  return (
    <li className="grid gap-1 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-center sm:gap-4" data-mode={title}>
      <span className="text-[14.5px] font-medium">{title}</span>
      <span className="min-w-0 text-[13px] text-muted">
        {offer}
        {m.ok ? (
          <span className="qg-mono block text-[12px] text-faint">
            {m.protocol} · {m.group ? groupName(m.group) : "group not reported"} · {m.ms} ms
          </span>
        ) : (
          <span className="qg-mono block text-[12px] text-faint [overflow-wrap:anywhere]">{m.error ?? "failed"}</span>
        )}
      </span>
      <span className={`qg-chip ${m.ok ? "green" : "grey"} plain justify-self-start`}>{m.ok ? "handshake ok" : "no handshake"}</span>
    </li>
  );
}

/*
 * The live checker: one host, three handshakes from this site's server, nothing written on chain. The result arrives in
 * one answer; the rows show the three handshakes in the order they ran.
 */
export function LiveCheck({ initial = "", tone = "dark", oneClick }: { initial?: string; tone?: "dark" | "lime"; oneClick?: string[] }) {
  const health = useJson<Health>("/api/health", 300_000);
  const [host, setHost] = useState(initial || DEFAULT_HOST);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Ok | Refused | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const unavailable = health.data ? !health.data.liveCheck : false;

  const check = async (h: string, push = true) => {
    const name = h.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    setResult(null);
    if (push && window.location.pathname === "/check") window.history.replaceState(null, "", `/check?host=${encodeURIComponent(name)}`);
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    try {
      const res = await fetch(`/api/check?host=${encodeURIComponent(name)}`, { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as (Ok | Refused) & { error?: string };
      if (!res.ok || !body || body.error) setError(body?.error ?? `The check could not run (${res.status}).`);
      else setResult(body);
    } catch {
      setError("This site's server could not be reached.");
    }
    setBusy(false);
    requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  useEffect(() => {
    if (initial) void check(initial, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const lime = tone === "lime";
  const onBoard = result?.ok ? boardHost(result.entry.host) : null;
  return (
    <div className="grid gap-5">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void check(host);
        }}
      >
        <label className="sr-only" htmlFor="qg-host">
          Host name
        </label>
        <input
          id="qg-host"
          className={`qg-input ${lime ? "" : "dark"}`}
          placeholder={DEFAULT_HOST}
          value={host}
          onChange={(e) => setHost(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="url"
          maxLength={260}
          data-testid="host-input"
        />
        <button type="submit" className={`qg-pill ${lime ? "dark" : "solid"}`} disabled={busy || unavailable || !host.trim()} data-testid="check-button">
          {busy ? <span className="qg-spinner" /> : null}
          {busy ? "Checking…" : "Check live"}
        </button>
      </form>
      {oneClick?.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[13px] ${lime ? "text-black/70" : "text-faint"}`}>One click:</span>
          {oneClick.map((h) => (
            <button key={h} type="button" disabled={busy || unavailable} className={`qg-pill ${lime ? "outline-dark" : "outline"} !px-3 !py-1.5 !text-[13px]`} onClick={() => (setHost(h), void check(h))} data-testid="one-click">
              {h}
            </button>
          ))}
        </div>
      ) : null}
      {unavailable ? (
        <p className={`text-[14px] ${lime ? "text-black/75" : "text-amber"}`} data-testid="live-unavailable">
          Live check unavailable on this server: its TLS library (OpenSSL {health.data?.runtime?.openssl ?? "?"}) cannot offer X25519MLKEM768. The anchored board is still readable.
        </p>
      ) : null}
      <div ref={box} className="scroll-mt-24" aria-live="polite">
        {busy ? (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-coal px-4 py-4 text-[14px] text-muted">
            <span className="qg-spinner" /> Resolving the name, then three TLS handshakes on port 443 from our server (up to 15 s)…
          </div>
        ) : null}
        {error ? <p className="qg-alert" data-testid="check-error">{error}</p> : null}
        {result && !result.ok ? (
          <div className="rounded-2xl border border-line bg-coal p-5 text-ink" data-testid="check-refused">
            <p className="text-[15px]">
              <span className="font-medium">{result.host}</span>: {result.reason}
            </p>
            <p className="mt-2 text-[13px] text-faint">No handshake was attempted. Nothing was recorded.</p>
          </div>
        ) : null}
        {result?.ok ? (
          <div className="overflow-hidden rounded-2xl border border-line bg-coal text-ink" data-testid="check-result">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4">
              <div className="min-w-0">
                <p className="text-[18px] font-medium [overflow-wrap:anywhere]">{result.entry.host}</p>
                <p className="qg-mono text-[12px] text-faint [overflow-wrap:anywhere]">
                  {result.entry.ip} · {tlsName(result.entry.tls)} · {summaryGroup(result.entry)}
                  {result.entry.cipher ? ` · ${result.entry.cipher}` : ""}
                </p>
              </div>
              <ResultChip result={result.entry.result} long />
            </div>
            <ul>
              {MODES.map((m) => (
                <ModeRow key={m.key} title={m.title} offer={m.offer} m={result.entry.detail[m.key]} />
              ))}
            </ul>
            <div className="grid gap-2 border-t border-line px-4 py-4 text-[13px] text-muted">
              <p data-testid="not-on-chain">
                <span className="font-medium text-ink">Not on chain:</span> this is a live check from {result.vantage} at {time(result.at)}
                {result.cached ? " (kept for 10 minutes per host, so repeated requests do not reach the host again)" : ""}.{" "}
                {health.data?.latestRound ? (
                  <>
                    Board hosts are anchored daily (<Link className="qg-link" href={`/round/${health.data.latestRound}`}>round #{health.data.latestRound}</Link>).
                  </>
                ) : (
                  <>{noRoundLine(health.data?.ledgerDeployed ?? true)}</>
                )}
              </p>
              {result.entry.certFp && /^0x0+$/.test(result.entry.certFp) === false ? (
                <p className="qg-mono text-[12px] text-faint [overflow-wrap:anywhere]">certificate sha256 {result.entry.certFp.slice(2)}</p>
              ) : null}
              <p className="text-faint">
                Results can differ by region and CDN: another vantage point may reach a different server. A green result is not a security guarantee; it says one handshake used the hybrid group.
                {onBoard ? (
                  <>
                    {" "}This host is on the <Link className="qg-link" href="/board">daily board</Link>.
                  </>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
