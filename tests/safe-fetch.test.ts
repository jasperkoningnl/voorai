import { describe, expect, it } from "vitest";
import { FetchRejected, ipIsBlocked, normaliseUrl } from "../lib/safe-fetch";

describe("ipIsBlocked", () => {
  it("blocks loopback, private and link-local IPv4", () => {
    for (const address of [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254", // cloud metadata
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
    ]) {
      expect(ipIsBlocked(address), address).toBe(true);
    }
  });

  it("allows ordinary public IPv4", () => {
    for (const address of ["1.1.1.1", "8.8.8.8", "172.32.0.1", "192.169.0.1", "93.184.216.34"]) {
      expect(ipIsBlocked(address), address).toBe(false);
    }
  });

  it("blocks loopback and private IPv6", () => {
    for (const address of ["::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1"]) {
      expect(ipIsBlocked(address), address).toBe(true);
    }
  });

  it("sees through IPv4-mapped IPv6 addresses", () => {
    expect(ipIsBlocked("::ffff:127.0.0.1")).toBe(true);
    expect(ipIsBlocked("::ffff:169.254.169.254")).toBe(true);
    expect(ipIsBlocked("::ffff:8.8.8.8")).toBe(false);
  });

  it("allows public IPv6", () => {
    expect(ipIsBlocked("2606:4700:4700::1111")).toBe(false);
  });

  it("blocks anything that is not an IP address at all", () => {
    expect(ipIsBlocked("not-an-ip")).toBe(true);
    expect(ipIsBlocked("")).toBe(true);
  });
});

describe("normaliseUrl", () => {
  it("assumes https when no scheme is given", () => {
    expect(normaliseUrl("example.com").toString()).toBe("https://example.com/");
  });

  it("keeps an explicit http scheme and path", () => {
    expect(normaliseUrl("http://example.com/docs").toString()).toBe("http://example.com/docs");
  });

  it("rejects non-http schemes", () => {
    for (const input of ["file:///etc/passwd", "gopher://example.com", "ftp://example.com"]) {
      expect(() => normaliseUrl(input), input).toThrow(FetchRejected);
    }
  });

  it("rejects non-standard ports", () => {
    expect(() => normaliseUrl("http://example.com:8080")).toThrow(/poorten/);
    expect(() => normaliseUrl("https://example.com:22")).toThrow(/poorten/);
  });

  it("accepts the default ports written out", () => {
    expect(() => normaliseUrl("http://example.com:80")).not.toThrow();
    expect(() => normaliseUrl("https://example.com:443")).not.toThrow();
  });

  it("rejects empty input", () => {
    expect(() => normaliseUrl("   ")).toThrow(FetchRejected);
  });

  it("does not treat a bare word as a valid site", () => {
    // "https://hello" parses, but has no dot; DNS resolution is what stops it,
    // so we only assert it stays a hostname we can hand to the guard.
    expect(normaliseUrl("hello").hostname).toBe("hello");
  });
});
