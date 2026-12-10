// Throwaway self-signed certificate for the loopback handshake tests only (CN and SAN probe-test.localhost), created fresh
// in memory each run with a new P-256 key. Nothing here is stored or used outside the tests.
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";

const len = (n: number) => (n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]));
const tlv = (tag: number, body: Buffer) => Buffer.concat([Buffer.from([tag]), len(body.length), body]);
const seq = (...parts: Buffer[]) => tlv(0x30, Buffer.concat(parts));
const oid = (hex: string) => tlv(0x06, Buffer.from(hex, "hex"));
const utf8 = (s: string) => tlv(0x0c, Buffer.from(s, "utf8"));
const time = (d: Date) => tlv(0x18, Buffer.from(d.toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z", "ascii"));

const ECDSA_SHA256 = "2a8648ce3d040302";
const CN = "550403";
const BASIC_CONSTRAINTS = "551d13";
const SUBJECT_ALT_NAME = "551d11";

export function makeTestCert(name = "probe-test.localhost") {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const dn = seq(tlv(0x31, seq(oid(CN), utf8(name))));
  const alg = seq(oid(ECDSA_SHA256));
  const serial = randomBytes(16);
  serial[0] &= 0x7f;
  const now = Date.now();
  const ext = tlv(
    0xa3,
    seq(
      seq(oid(BASIC_CONSTRAINTS), tlv(0x01, Buffer.from([0xff])), tlv(0x04, seq(tlv(0x01, Buffer.from([0xff]))))),
      seq(oid(SUBJECT_ALT_NAME), tlv(0x04, seq(tlv(0x82, Buffer.from(name, "ascii"))))),
    ),
  );
  const tbs = seq(tlv(0xa0, tlv(0x02, Buffer.from([2]))), tlv(0x02, serial), alg, dn, seq(time(new Date(now - 3600_000)), time(new Date(now + 86_400_000))), dn, spki, ext);
  const sig = sign("sha256", tbs, privateKey);
  const der = seq(tbs, alg, tlv(0x03, Buffer.concat([Buffer.from([0]), sig])));
  const cert = `-----BEGIN CERTIFICATE-----\n${der.toString("base64").replace(/(.{64})/g, "$1\n").trim()}\n-----END CERTIFICATE-----\n`;
  const key = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  return { cert, key };
}
