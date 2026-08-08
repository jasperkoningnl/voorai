/**
 * A robots.txt parser and matcher following RFC 9309.
 *
 * The parts that actually matter for correctness, and that naive parsers get
 * wrong: consecutive `User-agent` lines share one group, the most specific
 * matching group wins, and within a group the longest matching path pattern
 * wins with Allow breaking ties.
 */

export interface RobotsRule {
  type: "allow" | "disallow";
  path: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

export interface ParsedRobots {
  groups: RobotsGroup[];
  sitemaps: string[];
  /** Lines we could not make sense of, useful for warning about typos. */
  unknownDirectives: string[];
  empty: boolean;
}

export interface MatchResult {
  allowed: boolean;
  /** The user-agent token of the group that applied, or null if none did. */
  matchedAgent: string | null;
  /** The rule that decided it, formatted as it would appear in robots.txt. */
  matchedRule: string | null;
}

const KNOWN_DIRECTIVES = new Set([
  "user-agent",
  "allow",
  "disallow",
  "sitemap",
  "crawl-delay",
  "host",
  "clean-param",
  "noindex",
  "request-rate",
  "visit-time",
]);

export function parseRobots(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  const unknownDirectives: string[] = [];

  let current: RobotsGroup | null = null;
  // Consecutive User-agent lines accumulate into one group; the first rule
  // after them closes the run.
  let acceptingAgents = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;

    const sep = line.indexOf(":");
    if (sep === -1) continue;

    const field = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();

    if (!KNOWN_DIRECTIVES.has(field)) {
      unknownDirectives.push(line);
      continue;
    }

    if (field === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }

    if (field === "user-agent") {
      if (!value) continue;
      if (!current || !acceptingAgents) {
        current = { agents: [], rules: [] };
        groups.push(current);
        acceptingAgents = true;
      }
      current.agents.push(value.toLowerCase());
      continue;
    }

    if (field === "allow" || field === "disallow") {
      if (!current) continue;
      acceptingAgents = false;
      current.rules.push({ type: field, path: value });
      continue;
    }

    // Remaining known directives (crawl-delay, host, ...) do not affect access.
    acceptingAgents = false;
  }

  return {
    groups,
    sitemaps,
    unknownDirectives,
    empty: groups.length === 0 && sitemaps.length === 0,
  };
}

/**
 * Turn a robots.txt path pattern into a regex. `*` matches any run of
 * characters and a trailing `$` anchors the end of the path.
 */
function patternToRegex(pattern: string): RegExp {
  let source = "";
  let anchoredEnd = false;
  let body = pattern;

  if (body.endsWith("$")) {
    anchoredEnd = true;
    body = body.slice(0, -1);
  }

  for (const char of body) {
    if (char === "*") {
      source += ".*";
    } else {
      source += char.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    }
  }

  return new RegExp("^" + source + (anchoredEnd ? "$" : ""));
}

/**
 * Pick the group that applies to `userAgent`. The longest matching token wins,
 * and `*` is only consulted when no specific token matches.
 */
function selectGroup(
  robots: ParsedRobots,
  userAgent: string,
): { group: RobotsGroup; agent: string } | null {
  const ua = userAgent.toLowerCase();
  let best: { group: RobotsGroup; agent: string } | null = null;
  let wildcard: { group: RobotsGroup; agent: string } | null = null;

  for (const group of robots.groups) {
    for (const agent of group.agents) {
      if (agent === "*") {
        // Keep the first wildcard group we see.
        wildcard ??= { group, agent };
        continue;
      }
      // RFC 9309 matches the product token; real crawlers send it with a
      // version suffix, so a prefix match keeps us aligned with practice.
      if (ua === agent || ua.startsWith(agent)) {
        if (!best || agent.length > best.agent.length) {
          best = { group, agent };
        }
      }
    }
  }

  return best ?? wildcard;
}

export function isAllowed(
  robots: ParsedRobots,
  userAgent: string,
  path: string,
): MatchResult {
  const selected = selectGroup(robots, userAgent);
  if (!selected) {
    return { allowed: true, matchedAgent: null, matchedRule: null };
  }

  let winner: RobotsRule | null = null;
  let winnerLength = -1;

  for (const rule of selected.group.rules) {
    // An empty Disallow means "nothing is disallowed" and carries no weight.
    if (rule.path === "") continue;
    if (!patternToRegex(rule.path).test(path)) continue;

    const length = rule.path.length;
    if (length > winnerLength) {
      winner = rule;
      winnerLength = length;
    } else if (length === winnerLength && rule.type === "allow") {
      // Equally specific rules resolve in favour of Allow.
      winner = rule;
    }
  }

  if (!winner) {
    return { allowed: true, matchedAgent: selected.agent, matchedRule: null };
  }

  return {
    allowed: winner.type === "allow",
    matchedAgent: selected.agent,
    matchedRule: `${winner.type === "allow" ? "Allow" : "Disallow"}: ${winner.path}`,
  };
}
