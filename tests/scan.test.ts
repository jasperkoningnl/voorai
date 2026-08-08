import { describe, expect, it } from "vitest";
import { looksLikeResource } from "../lib/scan";

describe("looksLikeResource", () => {
  it("accepts a genuine plain-text file", () => {
    expect(looksLikeResource(200, "text/plain; charset=utf-8", "User-agent: *\n", "text")).toBe(
      true,
    );
    expect(looksLikeResource(200, "", "# llms.txt\n\n> Een site.", "text")).toBe(true);
  });

  it("rejects an HTML soft-404 served with status 200", () => {
    expect(
      looksLikeResource(200, "text/html", "<!doctype html><html><body>Niet gevonden", "text"),
    ).toBe(false);
    // Even when the content-type lies, the body gives it away.
    expect(looksLikeResource(200, "text/plain", "<!DOCTYPE html><html>", "text")).toBe(false);
  });

  it("rejects a JSON error body served with status 200", () => {
    expect(looksLikeResource(200, "application/json", '{"message":"not found"}', "text")).toBe(
      false,
    );
    expect(looksLikeResource(200, "text/plain", '{"error":true}', "text")).toBe(false);
  });

  it("rejects any non-200 status", () => {
    expect(looksLikeResource(404, "text/plain", "User-agent: *", "text")).toBe(false);
    expect(looksLikeResource(403, "text/plain", "User-agent: *", "text")).toBe(false);
    expect(looksLikeResource(301, "text/plain", "User-agent: *", "text")).toBe(false);
  });

  it("rejects an empty body", () => {
    expect(looksLikeResource(200, "text/plain", "   \n ", "text")).toBe(false);
    expect(looksLikeResource(200, "application/xml", "", "xml")).toBe(false);
  });

  it("requires a sitemap to actually be XML", () => {
    expect(
      looksLikeResource(200, "application/xml", "<?xml version='1.0'?><urlset>", "xml"),
    ).toBe(true);
    expect(looksLikeResource(200, "text/plain", "geen xml hier", "xml")).toBe(false);
    expect(looksLikeResource(200, "text/html", "<!doctype html><html>", "xml")).toBe(false);
  });
});
