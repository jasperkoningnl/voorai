export type Verdict = "pass" | "warn" | "fail" | "info";

export interface Snippet {
  caption?: string;
  code: string;
}

export interface Finding {
  /** Stable identifier, handy for linking to a specific result. */
  id: string;
  title: string;
  verdict: Verdict;
  /** What we actually observed on the site. */
  detail: string;
  /** What to do about it. Omitted when nothing needs doing. */
  advice?: string;
  snippet?: Snippet;
  /** Relative importance inside its category. `info` findings use weight 0. */
  weight: number;
  /** 0..1 */
  score: number;
}

export interface CategoryResult {
  id: string;
  title: string;
  description: string;
  weight: number;
  /** 0..100, or null when the category had nothing scoreable. */
  score: number | null;
  findings: Finding[];
}

/** How a crawler is meant to be used, which changes what blocking it costs you. */
export type CrawlerPurpose = "training" | "search" | "user";

export interface CrawlerVerdict {
  token: string;
  vendor: string;
  purpose: CrawlerPurpose;
  allowed: boolean;
  /** The robots.txt group that decided it, e.g. "*" or "GPTBot". */
  matchedAgent: string | null;
  /** The winning rule, e.g. "Disallow: /". */
  matchedRule: string | null;
}

export interface Report {
  requestedUrl: string;
  finalUrl: string;
  fetchedAt: string;
  durationMs: number;
  /** 0..100 */
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  categories: CategoryResult[];
  crawlers: CrawlerVerdict[];
  /** Highest-impact fixes, ordered. */
  priorities: Finding[];
}

export interface SubResource {
  ok: boolean;
  status: number;
  url: string;
  text: string;
}

/** Everything fetched from a site, ready for pure analysis. */
export interface SiteSnapshot {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  html: string;
  responseTimeMs: number;
  /** Intermediate URLs, excluding the final one. */
  redirects: string[];
  truncated: boolean;
  robots: SubResource | null;
  llms: SubResource | null;
  llmsFull: SubResource | null;
  sitemap: SubResource | null;
}
