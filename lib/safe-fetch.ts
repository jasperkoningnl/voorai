import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * The site under test is chosen by whoever visits us, so every request is an
 * SSRF attempt until proven otherwise. We only speak http(s) on the standard
 * ports, we resolve the hostname and reject anything pointing at private or
 * reserved space, and we re-run that check on every redirect hop — redirecting
 * to 169.254.169.254 is the oldest trick in the book.
 *
 * Note: this resolves the name and then lets fetch resolve it again, so a
 * determined DNS-rebinding attacker has a window. Closing it fully means
 * pinning the socket to a validated IP, which the fetch API does not expose.
 * The remaining exposure is a request to an internal address whose response we
 * would still have to hand back — acceptable here because nothing in this
 * deployment sits on a private network worth reaching.
 */

const MAX_REDIRECTS = 5;
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 12_000;

export const USER_AGENT =
  "voorai-checker/1.0 (+https://voorai.vercel.app; website readiness checker)";

export class FetchRejected extends Error {
  constructor(
    message: string,
    readonly code:
      | "invalid_url"
      | "blocked_host"
      | "too_many_redirects"
      | "timeout"
      | "network",
  ) {
    super(message);
    this.name = "FetchRejected";
  }
}

function ipv4IsBlocked(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;

  if (a === 0) return true; // "this network"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && parts[2] === 0) return true; // IETF protocol assignments
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast and reserved

  return false;
}

function ipv6IsBlocked(address: string): boolean {
  const addr = address.toLowerCase().split("%")[0];

  if (addr === "::" || addr === "::1") return true;

  // IPv4-mapped and IPv4-compatible forms carry a v4 address inside.
  const embedded = addr.match(/^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/);
  if (embedded) return ipv4IsBlocked(embedded[1]);

  const head = addr.split(":")[0];
  const leading = parseInt(head || "0", 16);

  if ((leading & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((leading & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((leading & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (addr.startsWith("2001:db8:")) return true; // documentation
  if (addr.startsWith("64:ff9b:")) return true; // NAT64

  return false;
}

export function ipIsBlocked(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsBlocked(address);
  if (family === 6) return ipv6IsBlocked(address);
  return true;
}

/** Normalise user input like "example.com" into a URL we are willing to fetch. */
export function normaliseUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) throw new FetchRejected("Geen URL opgegeven.", "invalid_url");

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new FetchRejected(`"${input}" is geen geldige URL.`, "invalid_url");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchRejected("Alleen http:// en https:// worden ondersteund.", "invalid_url");
  }

  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchRejected("Alleen de standaardpoorten 80 en 443 zijn toegestaan.", "blocked_host");
  }

  if (!url.hostname) {
    throw new FetchRejected("De URL bevat geen hostnaam.", "invalid_url");
  }

  return url;
}

const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".home.arpa"];

export async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (host === "localhost" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new FetchRejected(`"${hostname}" verwijst naar een interne host.`, "blocked_host");
  }

  if (isIP(host)) {
    if (ipIsBlocked(host)) {
      throw new FetchRejected(`"${hostname}" is een intern IP-adres.`, "blocked_host");
    }
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new FetchRejected(`Kan "${hostname}" niet opzoeken in DNS.`, "network");
  }

  if (addresses.length === 0) {
    throw new FetchRejected(`"${hostname}" heeft geen IP-adres.`, "network");
  }

  for (const { address } of addresses) {
    if (ipIsBlocked(address)) {
      throw new FetchRejected(
        `"${hostname}" verwijst naar een intern adres (${address}).`,
        "blocked_host",
      );
    }
  }
}

export interface SafeResponse {
  url: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  body: string;
  truncated: boolean;
  redirects: string[];
  durationMs: number;
}

async function readCapped(
  response: Response,
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: "", truncated: false };

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > MAX_BYTES) {
        chunks.push(value.subarray(0, value.byteLength - (total - MAX_BYTES)));
        truncated = true;
        break;
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { text: new TextDecoder("utf-8").decode(merged), truncated };
}

/** Fetch a URL, following redirects manually so every hop gets re-validated. */
export async function safeFetch(input: string | URL): Promise<SafeResponse> {
  let url = input instanceof URL ? input : normaliseUrl(input);
  const redirects: string[] = [];
  const startedAt = Date.now();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url.hostname);

    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,text/plain,*/*;q=0.8",
          "accept-language": "nl,en;q=0.8",
        },
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new FetchRejected("De server reageerde niet binnen 12 seconden.", "timeout");
      }
      throw new FetchRejected(
        `Kan ${url.hostname} niet bereiken: ${error instanceof Error ? error.message : "onbekende fout"}`,
        "network",
      );
    }

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      if (hop === MAX_REDIRECTS) {
        throw new FetchRejected("Te veel redirects (meer dan 5).", "too_many_redirects");
      }
      redirects.push(url.toString());
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new FetchRejected(`Ongeldige redirect naar "${location}".`, "invalid_url");
      }
      // Re-run the full guard on the new target, ports and scheme included.
      url = normaliseUrl(next.toString());
      continue;
    }

    const { text, truncated } = await readCapped(response);
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    return {
      url: url.toString(),
      status: response.status,
      ok: response.ok,
      headers,
      body: text,
      truncated,
      redirects,
      durationMs: Date.now() - startedAt,
    };
  }

  throw new FetchRejected("Te veel redirects (meer dan 5).", "too_many_redirects");
}

/** Fetch a companion file; a failure is a result, not an error. */
export async function tryFetch(url: string): Promise<SafeResponse | null> {
  try {
    return await safeFetch(url);
  } catch {
    return null;
  }
}
