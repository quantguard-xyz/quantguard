import { RESULT_LABEL, RESULT_TONE, type ResultCode } from "@/lib/qg/leaf";

/** Short words for chips; the long label is the title. */
const SHORT: Record<ResultCode, string> = { 0: "No handshake", 1: "Older TLS only", 2: "Classical only", 3: "Hybrid PQ" };

export function ResultChip({ result, long = false }: { result: number; long?: boolean }) {
  const r = (result in SHORT ? result : 0) as ResultCode;
  return (
    <span className={`qg-chip ${RESULT_TONE[r]}`} title={RESULT_LABEL[r]} data-result={r}>
      {long ? RESULT_LABEL[r] : SHORT[r]}
    </span>
  );
}

/** The four results in plain words, used on /check, /board and /docs. */
export const RESULT_MEANING: { result: ResultCode; title: string; body: string }[] = [
  { result: 3, title: "Hybrid post-quantum key exchange", body: "A TLS 1.3 handshake that offered only X25519MLKEM768 succeeded. The session key mixes X25519 with ML-KEM-768 (NIST FIPS 203), a design meant to keep recorded traffic closed as long as either part holds." },
  { result: 2, title: "Classical key exchange", body: "The host speaks TLS 1.3, but a handshake that offered only X25519MLKEM768 was refused. The session key comes from X25519 or P-256 alone, which a large enough quantum computer, if one is ever built, could recover from recorded traffic." },
  { result: 1, title: "Older TLS only", body: "The host completed a handshake only with TLS 1.2 or older. The post-quantum group is defined for TLS 1.3, so it cannot be used here at all." },
  { result: 0, title: "No handshake", body: "No handshake completed from our server: the host refused, timed out, or its certificate did not validate. This is grey, never red: it says nothing about the host's key exchange." },
];
