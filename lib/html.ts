import { parse, type HTMLElement } from "node-html-parser";

export interface JsonLdBlock {
  raw: string;
  valid: boolean;
  types: string[];
}

export interface HtmlFacts {
  title: string | null;
  metaDescription: string | null;
  lang: string | null;
  canonical: string | null;
  metaRobots: string | null;
  openGraph: Record<string, string>;
  jsonLd: JsonLdBlock[];
  headings: { level: number; text: string }[];
  /** Visible text with scripts, styles and templates removed. */
  text: string;
  wordCount: number;
  scriptCount: number;
  scriptBytes: number;
  /** Non-empty when the body looks like an unhydrated single-page-app shell. */
  spaRootMarker: string | null;
  hasMainLandmark: boolean;
  hasNavLandmark: boolean;
  imageCount: number;
  imagesMissingAlt: number;
  feedUrls: string[];
  linkCount: number;
}

function collectTypes(node: unknown, into: Set<string>): void {
  if (Array.isArray(node)) {
    for (const item of node) collectTypes(item, into);
    return;
  }
  if (!node || typeof node !== "object") return;

  const record = node as Record<string, unknown>;
  const type = record["@type"];
  if (typeof type === "string") into.add(type);
  else if (Array.isArray(type)) {
    for (const t of type) if (typeof t === "string") into.add(t);
  }

  // @graph and nested entities carry types worth surfacing too.
  for (const key of ["@graph", "mainEntity", "itemListElement"]) {
    if (key in record) collectTypes(record[key], into);
  }
}

function textOf(element: HTMLElement | null): string | null {
  const value = element?.text?.trim();
  return value ? value : null;
}

/**
 * Detect the "empty shell" pattern: a body whose only real content is a mount
 * point waiting for JavaScript. Agents that do not run JS see nothing here.
 */
function findSpaRoot(root: HTMLElement, wordCount: number): string | null {
  if (wordCount > 60) return null;

  const candidates: [string, string][] = [
    ["#root", 'div id="root"'],
    ["#app", 'div id="app"'],
    ["#__next", 'div id="__next"'],
    ["#__nuxt", 'div id="__nuxt"'],
    ["[ng-app]", "ng-app"],
    ["[data-reactroot]", "data-reactroot"],
  ];

  for (const [selector, label] of candidates) {
    const element = root.querySelector(selector);
    if (element && element.text.trim().length < 200) return label;
  }

  return null;
}

export function extractHtmlFacts(html: string): HtmlFacts {
  const root = parse(html, {
    lowerCaseTagName: true,
    comment: false,
    blockTextElements: { script: true, noscript: true, style: true, pre: true },
  });

  const scripts = root.querySelectorAll("script");
  const scriptBytes = scripts.reduce((total, node) => total + node.innerHTML.length, 0);

  // Strip everything the reader never sees before measuring content.
  const body = root.querySelector("body") ?? root;
  const stripped = parse(body.innerHTML, { comment: false });
  for (const node of stripped.querySelectorAll("script, style, noscript, template, svg")) {
    node.remove();
  }
  const text = stripped.text.replace(/\s+/g, " ").trim();
  const wordCount = text ? text.split(" ").filter(Boolean).length : 0;

  const openGraph: Record<string, string> = {};
  let metaDescription: string | null = null;
  let metaRobots: string | null = null;

  for (const meta of root.querySelectorAll("meta")) {
    const name = meta.getAttribute("name")?.toLowerCase();
    const property = meta.getAttribute("property")?.toLowerCase();
    const content = meta.getAttribute("content")?.trim();
    if (!content) continue;

    if (name === "description") metaDescription ??= content;
    if (name === "robots") metaRobots ??= content;
    if (property?.startsWith("og:")) openGraph[property] = content;
    if (name?.startsWith("twitter:")) openGraph[name] = content;
  }

  const jsonLd: JsonLdBlock[] = [];
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    const raw = script.innerHTML.trim();
    try {
      const parsed = JSON.parse(raw);
      const types = new Set<string>();
      collectTypes(parsed, types);
      jsonLd.push({ raw, valid: true, types: [...types] });
    } catch {
      jsonLd.push({ raw, valid: false, types: [] });
    }
  }

  const headings = root
    .querySelectorAll("h1, h2, h3, h4, h5, h6")
    .map((node) => ({
      level: Number(node.rawTagName.slice(1)),
      text: node.text.replace(/\s+/g, " ").trim(),
    }))
    .filter((heading) => heading.text.length > 0);

  const images = root.querySelectorAll("img");
  const feedUrls = root
    .querySelectorAll('link[rel="alternate"]')
    .filter((node) => {
      const type = node.getAttribute("type")?.toLowerCase() ?? "";
      return type.includes("rss") || type.includes("atom") || type.includes("feed");
    })
    .map((node) => node.getAttribute("href") ?? "")
    .filter(Boolean);

  return {
    title: textOf(root.querySelector("title")),
    metaDescription,
    lang: root.querySelector("html")?.getAttribute("lang")?.trim() ?? null,
    canonical: root.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() ?? null,
    metaRobots,
    openGraph,
    jsonLd,
    headings,
    text,
    wordCount,
    scriptCount: scripts.length,
    scriptBytes,
    spaRootMarker: findSpaRoot(root, wordCount),
    hasMainLandmark: root.querySelectorAll("main, [role=main]").length > 0,
    hasNavLandmark: root.querySelectorAll("nav, [role=navigation]").length > 0,
    imageCount: images.length,
    imagesMissingAlt: images.filter((node) => node.getAttribute("alt") === undefined).length,
    feedUrls,
    linkCount: root.querySelectorAll("a[href]").length,
  };
}
