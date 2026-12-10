import Link from "next/link";
import { PageHead, Section } from "@/components/qg/Section";
import { BRAND, CHAIN } from "@/config/brand";
import { LEDGER_RULES } from "@/config/contracts";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/docs",
  title: `Docs: results, rounds, verification and running a prober | ${BRAND.name}`,
  description: "How a check is classified, how a round is built and anchored, how to verify one without this site, and how to run a second prober.",
});

const VERIFY = `import { createPublicClient, http, decodeFunctionData, keccak256 } from "viem";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
// 1. round = ledger.round(id)            -> prober, window, count, root, pkHash, bundleHash
// 2. tx    = getTransaction(postRound tx) -> args[3] is the round file (bundle)
// 3. keccak256(bundle) == round.bundleHash
// 4. bundle = inflateRaw(bundle.slice(1)) -> JSON { entries, sig, ... }
// 5. root  = merkle(sorted pairs, leaf = keccak256(keccak256(abi.encode(window, hostHash, result,
//            modes, group, tlsVersion, certFp, checkedAt)))) == round.root
// 6. digest = ledger.roundDigest(prober, window, root, count)
// 7. ml_dsa44.verify(sig, digest, publicKey) with keccak256(publicKey) == round.pkHash
//    (publicKey: the ProberRegistered event of that prober)`;

const RUN = `# 1. a new ML-DSA-44 key (seed file mode 600, public key next to it)
npm run prober:keygen -- /absolute/path/quantguard-prober.seed

# 2. register: publishes the key and locks the ${LEDGER_RULES.bondEth} ETH bond
QUANTGUARD_PROBER_SK_PATH=/absolute/path/quantguard-prober.seed \\
QUANTGUARD_PROBER_GAS_KEY_PATH=/absolute/path/prober-eth.key \\
npm run prober -- --register "your label, max 64 bytes"

# 3. once a day (cron), from a machine that stays on
QUANTGUARD_PROBER_SK_PATH=... QUANTGUARD_PROBER_GAS_KEY_PATH=... \\
QUANTGUARD_PROBER_VANTAGE="city, hosting provider" npm run prober`;

export default function DocsPage() {
  return (
    <>
      <PageHead label="Docs" title="How it works" lead="Everything the site shows can be rebuilt from Robinhood Chain and a TLS client of your own." />
      <Section label="Results" title="Classification">
        <div className="qg-prose max-w-[820px]">
          <p>Each check runs three handshakes on port 443 against the same address:</p>
          <ul>
            <li>
              <strong>Hybrid only</strong>: TLS 1.3, the only offered group is X25519MLKEM768 (IANA 0x11EC). If it completes, the result is green.
            </li>
            <li>
              <strong>Classical only</strong>: TLS 1.3, offering X25519, P-256 and P-384. If the host speaks TLS 1.3 but the hybrid-only handshake failed, the result is yellow.
            </li>
            <li>
              <strong>Browser-like</strong>: all four groups, TLS 1.2 or 1.3. If only TLS 1.2 or older completes, the result is red.
            </li>
          </ul>
          <p>
            If none completes, the result is grey (no handshake): a timeout, refusal or invalid certificate says nothing about key exchange, so it is never red. Each
            handshake&apos;s own error is kept in the result. Results can differ by region and CDN.
          </p>
          <p>
            The live checker needs a server whose TLS library can offer X25519MLKEM768 (OpenSSL 3.5 or newer, as in Node 22.20+ and 24.5+). When it cannot, the
            checker says &ldquo;live check unavailable on this server&rdquo; instead of guessing; <a href="/api/health">/api/health</a> shows the versions.
          </p>
        </div>
      </Section>
      <Section label="Rounds" title="What is anchored">
        <div className="qg-prose max-w-[820px]">
          <p>
            A round is one prober&apos;s results for one UTC day. Each result is a Merkle leaf: <code>keccak256(keccak256(abi.encode(window, hostHash, result, modes, group, tlsVersion, certFp, checkedAt)))</code>,
            pairs hashed in sorted order. The prober signs <code>keccak256(abi.encode(keccak256(&quot;QGUARD_ROUND_V1&quot;), chainid, ledger, prober, window, root, count))</code> with
            ML-DSA-44 (FIPS 204).
          </p>
          <p>
            <code>postRound(window, root, count, bundle)</code> stores the root, the count, the prober&apos;s key hash and the keccak256 of the bundle. The bundle (one
            version byte, then deflate-compressed JSON with every result and the signature) stays in the transaction&apos;s calldata, so anyone can fetch it from the
            chain; this site is not needed to read it.
          </p>
          <p>
            The contract does not verify the ML-DSA-44 signature itself: your browser does, from the anchored data. The contract binds each key to one address
            (a key cannot be reused by another prober), allows one round per prober per day, and lets anyone record that two probers anchored different results
            for the same host on the same day (<code>challengeRound</code>, both Merkle proofs checked on chain). The round file is signed with ML-DSA-44 so you can
            check it without trusting this site.
          </p>
        </div>
      </Section>
      <Section label="Verify" title="Verify a round without this site">
        <pre className="qg-pre">{VERIFY}</pre>
        <p className="mt-4 text-[14px] text-muted">
          The same steps run in your browser on every <Link className="qg-link" href="/rounds">round page</Link>, plus an eth_call to <code className="qg-code">proveLeaf</code> for one result.
        </p>
      </Section>
      <Section id="second-prober" label="Run a prober" title="Run a second prober">
        <div className="qg-prose mb-6 max-w-[820px]">
          <p>
            Today every prober is run by the QuantGuard team, so the board depends on the team. A prober run by someone else, from another place, is what turns
            &ldquo;the team says&rdquo; into &ldquo;N of M probers agree&rdquo;. The prober is a Node script in the source code; it needs Node 22.20+ or 24.5+, one
            ML-DSA-44 key, one {CHAIN.name} address with a little ETH, and a machine that stays on.
          </p>
          <p>
            Registering locks a bond of exactly {LEDGER_RULES.bondEth} ETH in the contract. It makes a crowd of throwaway probers cost something, and it comes back
            in full {LEDGER_RULES.bondDelayDays} days after you retire (<code>--retire</code>, then <code>--withdraw-bond</code>). Nobody else can take it.
          </p>
          <p>
            Gas measured in the contract&apos;s tests on a fork of {CHAIN.name}: a 40-result round uses about 164,000 gas of execution plus its calldata (about 5.7 KB);
            registering about 157,000. Real costs appear on <Link href="/evidence">/evidence</Link> from receipts once transactions exist.
          </p>
        </div>
        <pre className="qg-pre">{RUN}</pre>
        <p className="mt-4 text-[14px] text-muted">
          The key files are read from the paths you give and never printed. <code className="qg-code">--no-send</code> runs everything except broadcasting. A second
          prober run by the team is labelled &ldquo;run by the QuantGuard team&rdquo; on the board, never counted as independent.
        </p>
      </Section>
    </>
  );
}
