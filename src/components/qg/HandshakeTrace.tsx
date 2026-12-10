/*
 * The hero's signature: a wire from "your client" to "server" with the three messages a key exchange needs travelling along
 * it (ClientHello carrying the hybrid key share, ServerHello answering it, Finished). Pure CSS; static under reduced motion.
 */
export function HandshakeTrace() {
  return (
    <div className="qg-trace" aria-label="A TLS 1.3 handshake: ClientHello with an X25519MLKEM768 key share, ServerHello, Finished" role="img">
      <span className="wire" />
      <span className="end" style={{ left: 0 }}>
        client
      </span>
      <span className="end" style={{ right: 0 }}>
        server :443
      </span>
      <span className="track">
        <span className="pkt">
          ClientHello<span className="hidden sm:inline"> · X25519MLKEM768</span>
        </span>
        <span className="pkt back" style={{ animationDelay: "1.5s" }}>
          ServerHello<span className="hidden sm:inline"> · key share</span>
        </span>
        <span className="pkt" style={{ animationDelay: "3s" }}>
          Finished
        </span>
      </span>
    </div>
  );
}
