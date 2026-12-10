/*
 * Turns what a visitor typed into a host name we are willing to check, or a plain reason why not.
 * Accepted: a DNS name with at least one dot and an alphabetic top-level label (IDN converted to its ASCII form).
 * Refused: IP literals of any form, "localhost", single labels, ports other than 443, user info, anything over 253
 * characters. Paths, query strings and a scheme are stripped, so "https://example.com/x" checks example.com.
 */

export type HostOk = { ok: true; host: string };
export type HostErr = { ok: false; reason: string };

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

export function normalizeHost(input: string): HostOk | HostErr {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, reason: "Type a host name, for example rpc.example.com." };
  if (raw.length > 300) return { ok: false, reason: "That is too long to be a host name." };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, reason: "That does not look like a host name." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "Only web hosts can be checked." };
  if (url.username || url.password) return { ok: false, reason: "Remove the user name or password from the address." };
  if (url.port && url.port !== "443") return { ok: false, reason: "Only port 443 is checked." };
  let host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || /^[0-9.]+$/.test(host) || host.includes(":")) return { ok: false, reason: "IP addresses are not checked; use a host name." };
  if (/^0x[0-9a-f]+$/i.test(host)) return { ok: false, reason: "IP addresses are not checked; use a host name." };
  if (host.length > 253) return { ok: false, reason: "That host name is longer than DNS allows." };
  const labels = host.split(".");
  if (labels.length < 2) return { ok: false, reason: "Use a full host name with a dot, for example example.com." };
  if (!labels.every((l) => LABEL.test(l))) return { ok: false, reason: "That host name has characters DNS does not allow." };
  const tld = labels[labels.length - 1];
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(tld)) return { ok: false, reason: "The last part of the host name is not a real top-level domain." };
  if (["localhost", "local", "internal", "intranet", "lan", "home", "corp", "test", "invalid", "example", "onion", "arpa"].includes(tld)) {
    return { ok: false, reason: "Private or reserved names are not checked." };
  }
  host = labels.join(".");
  return { ok: true, host };
}
