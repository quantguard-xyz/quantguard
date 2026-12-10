import test from "node:test";
import assert from "node:assert/strict";
import tls from "node:tls";
import type { AddressInfo } from "node:net";
import { normalizeHost } from "./hostname";
import { isPublicIp } from "./ipguard";
import { handshake } from "./tlsprobe";
import { checkHost } from "./check";
import { makeTestCert } from "./testcert";

const { cert: TEST_CERT, key: TEST_KEY } = makeTestCert();
import { RESULT, GROUP, MODE, TLS } from "../qg/leaf";

test("host input: accepted forms", () => {
  assert.deepEqual(normalizeHost("https://Rpc.Example.com/path?x=1"), { ok: true, host: "rpc.example.com" });
  assert.deepEqual(normalizeHost("explorer.example.org."), { ok: true, host: "explorer.example.org" });
  assert.deepEqual(normalizeHost("example.com:443"), { ok: true, host: "example.com" });
  const idn = normalizeHost("bücher.de");
  assert.ok(idn.ok && idn.host === "xn--bcher-kva.de");
});

test("host input: refused forms", () => {
  for (const bad of ["", "localhost", "127.0.0.1", "[::1]", "http://10.0.0.1", "0x7f000001", "2130706433", "example.com:8443", "user@example.com", "foo", "a..b.com", "printer.local", "x.internal", "-bad.com", "metadata.google.internal", "example.test", `${"a".repeat(64)}.com`]) {
    assert.equal(normalizeHost(bad).ok, false, bad);
  }
});

test("address guard: private, loopback, link-local, CGNAT, reserved and mapped forms are refused", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1", "::1", "::", "fe80::1", "fd00::1", "fc00::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::a00:1", "2001:db8::1", "2002:a00:1::1", "::127.0.0.1"]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.215.14", "2606:4700::6810:84e5", "2a00:1450:4001:80b::200e", "::ffff:8.8.8.8"]) {
    assert.equal(isPublicIp(ip), true, ip);
  }
});

async function server(opts: tls.TlsOptions): Promise<{ port: number; close: () => void }> {
  return new Promise((resolve) => {
    const s = tls.createServer({ key: TEST_KEY, cert: TEST_CERT, ...opts }, (c) => c.end());
    s.listen(0, "127.0.0.1", () => resolve({ port: (s.address() as AddressInfo).port, close: () => s.close() }));
  });
}
const NAME = "probe-test.localhost";

async function checkLocal(port: number) {
  return checkHost("probe-test.quantguard.xyz", {
    resolve: async () => ({ ok: true, address: "127.0.0.1", family: 4, all: ["127.0.0.1"], via: "system" }),
    shake: (a, _h, m) => handshake(a, NAME, m, { port, ca: TEST_CERT, timeoutMs: 3000 }),
  });
}

test("loopback server with hybrid + classical groups → green, X25519MLKEM768", async () => {
  const s = await server({ ecdhCurve: "X25519MLKEM768:X25519" });
  try {
    const r = await checkLocal(s.port);
    assert.ok(r.ok);
    assert.equal(r.entry.result, RESULT.HYBRID);
    assert.equal(r.entry.group, GROUP.X25519MLKEM768);
    assert.equal(r.entry.tls, TLS.TLS13);
    assert.equal(r.entry.modes, MODE.HYBRID_ONLY | MODE.CLASSICAL_ONLY | MODE.BROWSER_LIKE);
    assert.match(r.entry.certFp, /^0x[0-9a-f]{64}$/);
  } finally {
    s.close();
  }
});

test("loopback server with X25519 only → yellow, hybrid-only handshake refused", async () => {
  const s = await server({ ecdhCurve: "X25519" });
  try {
    const r = await checkLocal(s.port);
    assert.ok(r.ok);
    assert.equal(r.entry.result, RESULT.CLASSICAL);
    assert.equal(r.entry.group, GROUP.x25519);
    assert.equal(r.entry.detail.hybridOnly.ok, false);
    assert.equal(r.entry.modes, MODE.CLASSICAL_ONLY | MODE.BROWSER_LIKE);
  } finally {
    s.close();
  }
});

test("loopback server limited to TLS 1.2 → red", async () => {
  const s = await server({ maxVersion: "TLSv1.2", ecdhCurve: "P-256" });
  try {
    const r = await checkLocal(s.port);
    assert.ok(r.ok);
    assert.equal(r.entry.result, RESULT.OLD_TLS);
    assert.equal(r.entry.tls, TLS.TLS12);
    assert.equal(r.entry.group, GROUP.secp256r1);
  } finally {
    s.close();
  }
});

test("a certificate the client does not trust → grey, with the reason", async () => {
  const s = await server({ ecdhCurve: "X25519MLKEM768:X25519" });
  try {
    const r = await checkHost("probe-test.quantguard.xyz", {
      resolve: async () => ({ ok: true, address: "127.0.0.1", family: 4, all: ["127.0.0.1"], via: "system" }),
      shake: (a, _h, m) => handshake(a, NAME, m, { port: s.port, timeoutMs: 3000 }),
    });
    assert.ok(r.ok);
    assert.equal(r.entry.result, RESULT.UNREACHABLE);
    assert.match(r.entry.detail.browserLike.error ?? "", /certificate/);
  } finally {
    s.close();
  }
});

test("nothing listening → grey, no throw", async () => {
  const s = await server({});
  const port = s.port;
  s.close();
  const r = await checkLocal(port);
  assert.ok(r.ok);
  assert.equal(r.entry.result, RESULT.UNREACHABLE);
});

test("a private answer from DNS stops the check before any connection", async () => {
  let shakes = 0;
  const r = await checkHost("rebind.example.com", {
    resolve: async () => ({ ok: false, reason: "The name resolves to a private or reserved address, so it is not checked." }),
    shake: async () => {
      shakes++;
      return { ok: false, ms: 0 };
    },
  });
  assert.equal(r.ok, false);
  assert.equal(shakes, 0);
});

import { resolveHost } from "./resolve";
function fakeDoh(map: Record<string, { A?: string[]; AAAA?: string[]; status?: number }>): typeof fetch {
  return (async (url: string) => {
    const u = new URL(url);
    const name = u.searchParams.get("name")!;
    const type = u.searchParams.get("type") as "A" | "AAAA";
    const rec = map[name] ?? { status: 3 };
    const data = rec[type] ?? [];
    return new Response(JSON.stringify({ Status: rec.status ?? 0, Answer: data.map((d) => ({ type: type === "A" ? 1 : 28, data: d })) }), { status: 200 });
  }) as unknown as typeof fetch;
}

test("resolver: all-public answers are pinned to the first IPv4", async () => {
  const r = await resolveHost("ok.example.org", { fetchImpl: fakeDoh({ "ok.example.org": { A: ["93.184.215.14", "93.184.215.15"], AAAA: ["2606:2800:21f:cb07:6820:80da:af6b:8b2c"] } }) });
  assert.ok(r.ok && r.address === "93.184.215.14" && r.via === "doh" && r.all.length === 3);
});

test("resolver: one private record among public ones refuses the whole host (rebinding)", async () => {
  for (const bad of ["10.0.0.5", "169.254.169.254", "127.0.0.1"]) {
    const r = await resolveHost("mixed.example.org", { fetchImpl: fakeDoh({ "mixed.example.org": { A: ["93.184.215.14", bad] } }) });
    assert.equal(r.ok, false, bad);
  }
  const v6 = await resolveHost("mixed6.example.org", { fetchImpl: fakeDoh({ "mixed6.example.org": { A: ["93.184.215.14"], AAAA: ["::ffff:192.168.0.1"] } }) });
  assert.equal(v6.ok, false);
});

test("resolver: a name with no records is refused with a plain reason", async () => {
  const r = await resolveHost("nothing.example.org", { fetchImpl: fakeDoh({}) });
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.reason, /does not resolve/);
});
