import { describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "../lib/robots";

describe("parseRobots", () => {
  it("groups consecutive user-agent lines together", () => {
    const robots = parseRobots(
      ["User-agent: GPTBot", "User-agent: ClaudeBot", "Disallow: /"].join("\n"),
    );

    expect(robots.groups).toHaveLength(1);
    expect(robots.groups[0].agents).toEqual(["gptbot", "claudebot"]);
    expect(robots.groups[0].rules).toEqual([{ type: "disallow", path: "/" }]);
  });

  it("starts a new group when a user-agent follows a rule", () => {
    const robots = parseRobots(
      ["User-agent: *", "Disallow: /admin", "User-agent: GPTBot", "Disallow: /"].join("\n"),
    );

    expect(robots.groups).toHaveLength(2);
    expect(robots.groups[1].agents).toEqual(["gptbot"]);
  });

  it("strips comments and collects sitemaps", () => {
    const robots = parseRobots(
      [
        "# leading comment",
        "User-agent: *   # inline comment",
        "Disallow: /private",
        "Sitemap: https://example.com/sitemap.xml",
      ].join("\n"),
    );

    expect(robots.groups[0].agents).toEqual(["*"]);
    expect(robots.groups[0].rules).toEqual([{ type: "disallow", path: "/private" }]);
    expect(robots.sitemaps).toEqual(["https://example.com/sitemap.xml"]);
  });

  it("records unrecognised directives instead of silently dropping them", () => {
    const robots = parseRobots(["User-agent: *", "Dissallow: /typo"].join("\n"));

    expect(robots.unknownDirectives).toEqual(["Dissallow: /typo"]);
    expect(robots.groups[0].rules).toHaveLength(0);
  });

  it("treats a file with no directives as empty", () => {
    expect(parseRobots("\n# nothing here\n").empty).toBe(true);
  });
});

describe("isAllowed", () => {
  it("allows everything when no group matches", () => {
    const robots = parseRobots("User-agent: GPTBot\nDisallow: /");
    expect(isAllowed(robots, "ClaudeBot", "/").allowed).toBe(true);
  });

  it("falls back to the wildcard group", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /");
    const result = isAllowed(robots, "PerplexityBot", "/");

    expect(result.allowed).toBe(false);
    expect(result.matchedAgent).toBe("*");
    expect(result.matchedRule).toBe("Disallow: /");
  });

  it("prefers a specific group over the wildcard, even a permissive one", () => {
    const robots = parseRobots(
      ["User-agent: *", "Disallow: /", "User-agent: GPTBot", "Allow: /"].join("\n"),
    );

    expect(isAllowed(robots, "GPTBot", "/anything").allowed).toBe(true);
    expect(isAllowed(robots, "CCBot", "/anything").allowed).toBe(false);
  });

  it("lets the longest matching path win regardless of rule order", () => {
    const robots = parseRobots(
      ["User-agent: *", "Disallow: /docs", "Allow: /docs/public"].join("\n"),
    );

    expect(isAllowed(robots, "GPTBot", "/docs/private").allowed).toBe(false);
    expect(isAllowed(robots, "GPTBot", "/docs/public/a").allowed).toBe(true);
  });

  it("resolves equally specific rules in favour of allow", () => {
    const robots = parseRobots(["User-agent: *", "Disallow: /a", "Allow: /a"].join("\n"));
    expect(isAllowed(robots, "GPTBot", "/a").allowed).toBe(true);
  });

  it("treats an empty disallow as no restriction", () => {
    const robots = parseRobots(["User-agent: *", "Disallow:"].join("\n"));
    const result = isAllowed(robots, "GPTBot", "/anything");

    expect(result.allowed).toBe(true);
    expect(result.matchedRule).toBeNull();
  });

  it("honours wildcards and end-of-path anchors", () => {
    const robots = parseRobots(
      ["User-agent: *", "Disallow: /*.pdf$", "Disallow: /a/*/secret"].join("\n"),
    );

    expect(isAllowed(robots, "GPTBot", "/files/report.pdf").allowed).toBe(false);
    expect(isAllowed(robots, "GPTBot", "/files/report.pdf.html").allowed).toBe(true);
    expect(isAllowed(robots, "GPTBot", "/a/b/secret").allowed).toBe(false);
  });

  it("matches agent tokens case-insensitively", () => {
    const robots = parseRobots("User-agent: gptbot\nDisallow: /");
    expect(isAllowed(robots, "GPTBot", "/").allowed).toBe(false);
  });

  it("does not let Google-Extended rules leak onto Googlebot", () => {
    const robots = parseRobots(
      ["User-agent: *", "Allow: /", "User-agent: Google-Extended", "Disallow: /"].join("\n"),
    );

    expect(isAllowed(robots, "Google-Extended", "/").allowed).toBe(false);
    expect(isAllowed(robots, "Googlebot", "/").allowed).toBe(true);
  });
});
