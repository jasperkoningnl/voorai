import { CRAWLERS } from "./crawlers";
import { extractHtmlFacts, type HtmlFacts } from "./html";
import { isAllowed, parseRobots, type ParsedRobots } from "./robots";
import type {
  CategoryResult,
  CrawlerVerdict,
  Finding,
  Report,
  SiteSnapshot,
  Verdict,
} from "./types";

interface FindingInput {
  id: string;
  title: string;
  weight: number;
  score: number;
  verdict?: Verdict;
  detail: string;
  advice?: string;
  snippet?: { caption?: string; code: string };
}

/** Derive the verdict from the score unless the caller overrides it. */
function finding(input: FindingInput): Finding {
  const verdict: Verdict =
    input.verdict ?? (input.score >= 1 ? "pass" : input.score >= 0.5 ? "warn" : "fail");
  return {
    id: input.id,
    title: input.title,
    verdict,
    detail: input.detail,
    advice: input.advice,
    snippet: input.snippet,
    weight: input.weight,
    score: input.score,
  };
}

function scoreCategory(findings: Finding[]): number | null {
  const scored = findings.filter((f) => f.weight > 0);
  if (scored.length === 0) return null;
  const total = scored.reduce((sum, f) => sum + f.weight, 0);
  const earned = scored.reduce((sum, f) => sum + f.weight * f.score, 0);
  return Math.round((earned / total) * 100);
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

// ---------------------------------------------------------------------------
// Crawler policy
// ---------------------------------------------------------------------------

export function evaluateCrawlers(robots: ParsedRobots | null, path = "/"): CrawlerVerdict[] {
  return CRAWLERS.map((crawler) => {
    if (!robots) {
      // No robots.txt at all means everything is permitted.
      return {
        token: crawler.token,
        vendor: crawler.vendor,
        purpose: crawler.purpose,
        allowed: true,
        matchedAgent: null,
        matchedRule: null,
      };
    }
    const result = isAllowed(robots, crawler.token, path);
    return {
      token: crawler.token,
      vendor: crawler.vendor,
      purpose: crawler.purpose,
      allowed: result.allowed,
      matchedAgent: result.matchedAgent,
      matchedRule: result.matchedRule,
    };
  });
}

// ---------------------------------------------------------------------------
// Category: findability
// ---------------------------------------------------------------------------

function buildFindability(
  snapshot: SiteSnapshot,
  robots: ParsedRobots | null,
  crawlers: CrawlerVerdict[],
): CategoryResult {
  const findings: Finding[] = [];
  const origin = new URL(snapshot.finalUrl).origin;

  if (!snapshot.robots || !snapshot.robots.ok) {
    findings.push(
      finding({
        id: "robots-exists",
        title: "robots.txt",
        weight: 2,
        score: 0.5,
        verdict: "warn",
        detail: snapshot.robots
          ? `${origin}/robots.txt gaf status ${snapshot.robots.status}.`
          : `${origin}/robots.txt is niet bereikbaar.`,
        advice:
          "Zonder robots.txt mag elke crawler alles. Dat werkt, maar je hebt geen enkele controle over wie je content gebruikt en waarvoor. Zet er één neer, al is het maar om bewust 'ja' te zeggen.",
        snippet: {
          caption: "robots.txt — alles toestaan, behalve training",
          code: [
            "User-agent: *",
            "Allow: /",
            "",
            "# Wel gevonden worden, niet meegetraind",
            "User-agent: GPTBot",
            "User-agent: ClaudeBot",
            "User-agent: Google-Extended",
            "User-agent: CCBot",
            "Disallow: /",
            "",
            `Sitemap: ${origin}/sitemap.xml`,
          ].join("\n"),
        },
      }),
    );
  } else {
    findings.push(
      finding({
        id: "robots-exists",
        title: "robots.txt",
        weight: 2,
        score: 1,
        detail: `Gevonden op ${origin}/robots.txt (${snapshot.robots.text.split(/\r?\n/).length} regels).`,
      }),
    );
  }

  // Blocking training crawlers is a legitimate choice, so it costs no points.
  // Blocking search and user-triggered crawlers costs you actual visibility.
  const visibility = crawlers.filter((c) => c.purpose === "search" || c.purpose === "user");
  const blocked = visibility.filter((c) => !c.allowed);
  const blockedTraining = crawlers.filter((c) => c.purpose === "training" && !c.allowed);

  findings.push(
    finding({
      id: "ai-crawler-policy",
      title: "Toegang voor AI-zoekmachines",
      weight: 4,
      score: blocked.length === 0 ? 1 : Math.max(0, 1 - blocked.length / visibility.length),
      detail:
        blocked.length === 0
          ? `Alle ${visibility.length} zoek- en gebruikerscrawlers mogen je pagina ophalen.`
          : `${blocked.length} van ${visibility.length} zoek- en gebruikerscrawlers worden geblokkeerd: ${blocked
              .map((c) => c.token)
              .join(", ")}.`,
      advice:
        blocked.length === 0
          ? undefined
          : "Deze crawlers bouwen de index waaruit AI-assistenten citeren, of halen een pagina op omdat een gebruiker je link deelt. Blokkeren betekent dat je simpelweg niet genoemd wordt. Blokkeer gericht de trainingscrawlers als dat je zorg is, niet de zoekcrawlers.",
    }),
  );

  if (blockedTraining.length > 0) {
    findings.push(
      finding({
        id: "training-policy",
        title: "Trainingsbeleid",
        weight: 0,
        score: 1,
        verdict: "info",
        detail: `Je blokkeert ${blockedTraining.length} trainingscrawler(s): ${blockedTraining
          .map((c) => c.token)
          .join(", ")}. Dat is een bewuste keuze en kost je geen zichtbaarheid.`,
      }),
    );
  }

  const sitemapInRobots = robots?.sitemaps ?? [];
  const sitemapReachable = snapshot.sitemap?.ok ?? false;
  const sitemapUrlCount = snapshot.sitemap?.ok
    ? (snapshot.sitemap.text.match(/<loc>/g) ?? []).length
    : 0;

  findings.push(
    finding({
      id: "sitemap",
      title: "Sitemap",
      weight: 3,
      score: sitemapReachable && sitemapInRobots.length > 0 ? 1 : sitemapReachable ? 0.7 : 0,
      detail: sitemapReachable
        ? `Sitemap gevonden op ${snapshot.sitemap!.url} met ${sitemapUrlCount} URL's.` +
          (sitemapInRobots.length > 0
            ? " Ook aangemeld in robots.txt."
            : " Nog niet aangemeld in robots.txt.")
        : "Geen bereikbare sitemap gevonden.",
      advice: sitemapReachable
        ? sitemapInRobots.length > 0
          ? undefined
          : "Voeg een Sitemap-regel toe aan robots.txt, dan hoeft geen enkele crawler te raden waar hij staat."
        : "Een sitemap is de goedkoopste manier om een crawler je volledige structuur te geven in plaats van hem van link naar link te laten hoppen.",
      snippet: sitemapInRobots.length === 0 ? { code: `Sitemap: ${origin}/sitemap.xml` } : undefined,
    }),
  );

  const hasLlms = snapshot.llms?.ok ?? false;
  findings.push(
    finding({
      id: "llms-txt",
      title: "llms.txt",
      weight: 2,
      score: hasLlms ? 1 : 0.4,
      verdict: hasLlms ? "pass" : "warn",
      detail: hasLlms
        ? `Gevonden op ${snapshot.llms!.url}` +
          (snapshot.llmsFull?.ok ? ", inclusief llms-full.txt." : ".")
        : "Geen llms.txt gevonden.",
      advice: hasLlms
        ? undefined
        : "llms.txt is een voorstel, geen standaard: nog niet elk model leest hem. Maar het is één markdownbestand dat in gewone taal uitlegt wat je site is en waar de belangrijkste pagina's staan — goedkoop om te maken, en het wordt wél opgepikt door onder andere ontwikkelaarstools.",
      snippet: hasLlms
        ? undefined
        : {
            caption: "/llms.txt",
            code: [
              "# Naam van je site",
              "",
              "> Eén zin die uitlegt wat je doet en voor wie.",
              "",
              "## Belangrijkste pagina's",
              "",
              `- [Documentatie](${origin}/docs): waar alles staat uitgelegd`,
              `- [Prijzen](${origin}/prijzen): wat het kost`,
              "",
              "## Optioneel",
              "",
              `- [Changelog](${origin}/changelog)`,
            ].join("\n"),
          },
    }),
  );

  if (robots && robots.unknownDirectives.length > 0) {
    findings.push(
      finding({
        id: "robots-syntax",
        title: "Onbekende regels in robots.txt",
        weight: 1,
        score: 0.5,
        verdict: "warn",
        detail: `Crawlers negeren deze regels: ${robots.unknownDirectives
          .slice(0, 3)
          .map((line) => `"${truncate(line, 60)}"`)
          .join(", ")}${robots.unknownDirectives.length > 3 ? ` en ${robots.unknownDirectives.length - 3} meer` : ""}.`,
        advice:
          "Meestal een typefout in een directive-naam. Alles wat niet herkend wordt, wordt stilzwijgend overgeslagen — je regel doet dan niets.",
      }),
    );
  }

  return {
    id: "findability",
    title: "Vindbaarheid",
    description: "Mag een AI je site binnen, en weet hij wat er te halen valt?",
    weight: 35,
    score: scoreCategory(findings),
    findings,
  };
}

// ---------------------------------------------------------------------------
// Category: comprehension
// ---------------------------------------------------------------------------

function buildComprehension(facts: HtmlFacts): CategoryResult {
  const findings: Finding[] = [];

  const titleLength = facts.title?.length ?? 0;
  findings.push(
    finding({
      id: "title",
      title: "Paginatitel",
      weight: 3,
      score: !facts.title ? 0 : titleLength < 10 || titleLength > 70 ? 0.6 : 1,
      detail: facts.title
        ? `"${truncate(facts.title, 80)}" (${titleLength} tekens).`
        : "Geen <title> gevonden.",
      advice: !facts.title
        ? "De titel is het eerste waar een model op terugvalt om je pagina te benoemen. Zonder titel citeert het je als 'een webpagina'."
        : titleLength < 10
          ? "Te kort om iets te betekenen. Beschrijf de pagina, niet alleen het merk."
          : titleLength > 70
            ? "Wordt afgekapt in de meeste weergaven. Zet het belangrijkste vooraan."
            : undefined,
    }),
  );

  const descLength = facts.metaDescription?.length ?? 0;
  findings.push(
    finding({
      id: "meta-description",
      title: "Meta description",
      weight: 2,
      // Both ends matter: too short says nothing, and past roughly 200 tekens
      // it stops being a summary and becomes a paragraph a model has to
      // condense itself — which is exactly the work you were saving it.
      score: !facts.metaDescription
        ? 0.2
        : descLength < 50
          ? 0.6
          : descLength > 200
            ? 0.7
            : 1,
      detail: facts.metaDescription
        ? `"${truncate(facts.metaDescription, 100)}" (${descLength} tekens).`
        : "Geen meta description gevonden.",
      advice: facts.metaDescription
        ? descLength < 50
          ? "Kort. Eén volledige zin die de pagina samenvat werkt beter dan een paar losse woorden."
          : descLength > 200
            ? "Dit is een alinea, geen samenvatting. Een model moet hem alsnog zelf indikken — precies het werk dat je hem uit handen wilde nemen. Twee zinnen die de pagina dekken zijn bruikbaarder dan vijf die hem uitventen."
            : undefined
        : "Modellen gebruiken dit als kant-en-klare samenvatting. Zonder description moeten ze er zelf één verzinnen uit je HTML, en dan bepalen zij hoe je pagina omschreven wordt.",
      snippet: facts.metaDescription
        ? undefined
        : { code: '<meta name="description" content="Eén zin die deze pagina samenvat.">' },
    }),
  );

  findings.push(
    finding({
      id: "lang",
      title: "Taal",
      weight: 1,
      score: facts.lang ? 1 : 0,
      detail: facts.lang ? `<html lang="${facts.lang}">` : "Het <html>-element heeft geen lang-attribuut.",
      advice: facts.lang
        ? undefined
        : "Zonder taalcode moet een model de taal raden. Bij korte pagina's en bij Nederlands met veel Engelse leenwoorden gaat dat regelmatig mis.",
      snippet: facts.lang ? undefined : { code: '<html lang="nl">' },
    }),
  );

  const h1s = facts.headings.filter((h) => h.level === 1);
  const jumps = facts.headings.reduce((count, heading, index) => {
    if (index === 0) return count;
    return heading.level - facts.headings[index - 1].level > 1 ? count + 1 : count;
  }, 0);

  findings.push(
    finding({
      id: "headings",
      title: "Koppenstructuur",
      weight: 2,
      score: h1s.length === 1 ? (jumps === 0 ? 1 : 0.7) : h1s.length === 0 ? 0.3 : 0.6,
      detail:
        `${facts.headings.length} koppen, waarvan ${h1s.length} h1.` +
        (jumps > 0 ? ` ${jumps} niveausprong(en), bijvoorbeeld een h2 direct gevolgd door een h4.` : ""),
      advice:
        h1s.length === 0
          ? "Geen h1. Dat is de kop waaraan een model afleidt waar de pagina over gaat."
          : h1s.length > 1
            ? "Meerdere h1's maken onduidelijk wat het hoofdonderwerp is. Gebruik er één, en h2 voor de secties."
            : jumps > 0
              ? "Sla geen niveaus over. De koppenhiërarchie is hoe een model je pagina in secties opdeelt."
              : undefined,
    }),
  );

  const validJsonLd = facts.jsonLd.filter((block) => block.valid);
  const brokenJsonLd = facts.jsonLd.filter((block) => !block.valid);
  const types = [...new Set(validJsonLd.flatMap((block) => block.types))];

  findings.push(
    finding({
      id: "json-ld",
      title: "Structured data (JSON-LD)",
      weight: 3,
      score: brokenJsonLd.length > 0 ? 0.3 : validJsonLd.length > 0 ? 1 : 0,
      detail:
        brokenJsonLd.length > 0
          ? `${brokenJsonLd.length} JSON-LD blok(ken) bevatten ongeldige JSON en worden genegeerd.`
          : validJsonLd.length > 0
            ? `${validJsonLd.length} blok(ken) gevonden${types.length > 0 ? `: ${types.join(", ")}.` : "."}`
            : "Geen JSON-LD gevonden.",
      advice:
        brokenJsonLd.length > 0
          ? "Ongeldige JSON-LD wordt in stilte overgeslagen — je hebt het werk gedaan zonder het effect. Controleer op ontbrekende komma's en niet-geëscapete aanhalingstekens."
          : validJsonLd.length > 0
            ? undefined
            : "Dit is het verschil tussen 'ergens op de pagina staat een prijs' en 'de prijs is €49'. Structured data geeft feiten die een model letterlijk kan overnemen zonder te interpreteren.",
      snippet:
        validJsonLd.length > 0
          ? undefined
          : {
              caption: "Minimaal voorbeeld voor een organisatie",
              code: JSON.stringify(
                {
                  "@context": "https://schema.org",
                  "@type": "Organization",
                  name: "Jouw bedrijf",
                  url: "https://voorbeeld.nl",
                  description: "Wat je doet, in één zin.",
                },
                null,
                2,
              ),
            },
    }),
  );

  const ogKeys = Object.keys(facts.openGraph);
  const hasCore = ["og:title", "og:description"].every((key) => key in facts.openGraph);
  findings.push(
    finding({
      id: "open-graph",
      title: "Open Graph",
      weight: 1,
      score: hasCore ? 1 : ogKeys.length > 0 ? 0.6 : 0.2,
      detail:
        ogKeys.length > 0
          ? `${ogKeys.length} tag(s): ${ogKeys.slice(0, 6).join(", ")}${ogKeys.length > 6 ? "…" : ""}.`
          : "Geen Open Graph-tags gevonden.",
      advice: hasCore
        ? undefined
        : "Open Graph is bedoeld voor sociale previews, maar veel agents pakken deze tags als eerste omdat ze compact en betrouwbaar zijn.",
    }),
  );

  findings.push(
    finding({
      id: "canonical",
      title: "Canonical URL",
      weight: 1,
      score: facts.canonical ? 1 : 0.5,
      verdict: facts.canonical ? "pass" : "warn",
      detail: facts.canonical
        ? truncate(facts.canonical, 90)
        : "Geen canonical link gevonden.",
      advice: facts.canonical
        ? undefined
        : "Zonder canonical kan dezelfde pagina onder meerdere URL's geïndexeerd worden, en verdeel je je eigen autoriteit over varianten.",
    }),
  );

  if (facts.imageCount > 0) {
    const ratio = 1 - facts.imagesMissingAlt / facts.imageCount;
    findings.push(
      finding({
        id: "image-alt",
        title: "Alt-teksten",
        weight: 1,
        score: ratio,
        detail: `${facts.imagesMissingAlt} van ${facts.imageCount} afbeeldingen heeft geen alt-attribuut.`,
        advice:
          facts.imagesMissingAlt > 0
            ? "Alt-tekst is voor een tekstmodel de enige inhoud van een afbeelding. Zonder alt is het een gat in de pagina. Een lege alt=\"\" is prima voor decoratie."
            : undefined,
      }),
    );
  }

  return {
    id: "comprehension",
    title: "Begrijpelijkheid",
    description: "Kan een model vaststellen wat je pagina zegt, zonder te gokken?",
    weight: 35,
    score: scoreCategory(findings),
    findings,
  };
}

// ---------------------------------------------------------------------------
// Category: agent accessibility
// ---------------------------------------------------------------------------

function buildAccessibility(snapshot: SiteSnapshot, facts: HtmlFacts): CategoryResult {
  const findings: Finding[] = [];

  findings.push(
    finding({
      id: "http-status",
      title: "HTTP-status",
      weight: 2,
      score: snapshot.status === 200 ? 1 : snapshot.status < 400 ? 0.7 : 0,
      detail: `${snapshot.status}${snapshot.redirects.length > 0 ? ` na ${snapshot.redirects.length} redirect(s)` : ""}.`,
      advice:
        snapshot.status >= 400
          ? "Een foutstatus betekent dat crawlers niets opslaan, hoe goed de pagina er in een browser ook uitziet."
          : undefined,
    }),
  );

  // The single most consequential check: most crawlers do not run JavaScript.
  const jsOnly = facts.spaRootMarker !== null;
  findings.push(
    finding({
      id: "content-without-js",
      title: "Content zonder JavaScript",
      weight: 6,
      score: jsOnly ? 0 : facts.wordCount < 50 ? 0.2 : facts.wordCount < 200 ? 0.6 : 1,
      detail: jsOnly
        ? `De HTML bevat ${facts.wordCount} woorden en een lege mountpoint (${facts.spaRootMarker}). De pagina wordt volledig door JavaScript opgebouwd.`
        : `${facts.wordCount} woorden staan direct in de HTML.`,
      advice:
        jsOnly || facts.wordCount < 200
          ? "Vrijwel geen enkele AI-crawler voert JavaScript uit. Wat niet in de eerste HTML-respons zit, bestaat voor hen niet — hoe goed je pagina in een browser ook werkt. Server-side rendering of prerendering lost dit in één keer op; het is verreweg de grootste winst op deze lijst."
          : undefined,
    }),
  );

  const markupBytes = snapshot.html.length;
  const textRatio = markupBytes > 0 ? facts.text.length / markupBytes : 0;
  findings.push(
    finding({
      id: "text-ratio",
      title: "Verhouding tekst tot code",
      weight: 1,
      score: textRatio >= 0.1 ? 1 : textRatio >= 0.04 ? 0.6 : 0.3,
      detail: `${(textRatio * 100).toFixed(1)}% van de HTML is leesbare tekst (${Math.round(markupBytes / 1024)} kB HTML, waarvan ${Math.round(facts.scriptBytes / 1024)} kB inline script).`,
      advice:
        textRatio < 0.04
          ? "Er zit veel meer markup en script dan inhoud in de respons. Dat kost crawlers budget en maakt het lastiger om de kern eruit te halen."
          : undefined,
    }),
  );

  findings.push(
    finding({
      id: "landmarks",
      title: "Semantische structuur",
      weight: 1,
      score: facts.hasMainLandmark && facts.hasNavLandmark ? 1 : facts.hasMainLandmark ? 0.7 : 0.4,
      detail: `<main>: ${facts.hasMainLandmark ? "aanwezig" : "ontbreekt"}, <nav>: ${
        facts.hasNavLandmark ? "aanwezig" : "ontbreekt"
      }.`,
      advice: facts.hasMainLandmark
        ? undefined
        : "Met een <main>-element kan een parser je inhoud scheiden van menu, header en footer. Zonder landmarks komt je navigatie in elke samenvatting terecht.",
    }),
  );

  const robotsHeader = snapshot.headers["x-robots-tag"];
  const noindex = /noindex/i.test(robotsHeader ?? "") || /noindex/i.test(facts.metaRobots ?? "");
  findings.push(
    finding({
      id: "noindex",
      title: "Indexering",
      weight: 2,
      score: noindex ? 0 : 1,
      detail: noindex
        ? `Deze pagina staat op noindex (${robotsHeader ? `X-Robots-Tag: ${robotsHeader}` : `<meta name="robots" content="${facts.metaRobots}">`}).`
        : "Geen noindex-instructie gevonden.",
      advice: noindex
        ? "Alles wat je verder doet is zinloos zolang deze regel er staat: je vraagt expliciet om niet geïndexeerd te worden. Vaak een restant van een staging-omgeving die meeverhuisd is naar productie."
        : undefined,
    }),
  );

  findings.push(
    finding({
      id: "redirects",
      title: "Redirects",
      weight: 1,
      score: snapshot.redirects.length === 0 ? 1 : snapshot.redirects.length <= 2 ? 0.8 : 0.4,
      detail:
        snapshot.redirects.length === 0
          ? "De opgegeven URL antwoordt direct."
          : `${snapshot.redirects.length} redirect(s): ${snapshot.redirects.map((u) => truncate(u, 50)).join(" → ")} → ${truncate(snapshot.finalUrl, 50)}.`,
      advice:
        snapshot.redirects.length > 2
          ? "Lange redirectketens worden door sommige crawlers afgekapt. Verwijs in één stap naar de eindbestemming."
          : undefined,
    }),
  );

  findings.push(
    finding({
      id: "response-time",
      title: "Responstijd",
      weight: 1,
      score:
        snapshot.responseTimeMs < 800 ? 1 : snapshot.responseTimeMs < 2500 ? 0.7 : 0.3,
      detail: `${snapshot.responseTimeMs} ms tot de volledige HTML binnen was.`,
      advice:
        snapshot.responseTimeMs >= 2500
          ? "Trage responses verkleinen je crawlbudget: crawlers halen per bezoek minder pagina's op."
          : undefined,
    }),
  );

  if (facts.feedUrls.length > 0) {
    findings.push(
      finding({
        id: "feed",
        title: "Feed",
        weight: 0,
        score: 1,
        verdict: "info",
        detail: `RSS/Atom-feed aangemeld: ${truncate(facts.feedUrls[0], 70)}. Een feed is voor een agent de makkelijkste manier om updates te volgen.`,
      }),
    );
  }

  return {
    id: "accessibility",
    title: "Toegankelijkheid",
    description: "Krijgt een crawler zonder browser je inhoud überhaupt te zien?",
    weight: 30,
    score: scoreCategory(findings),
    findings,
  };
}

// ---------------------------------------------------------------------------

function gradeFor(score: number): Report["grade"] {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

export function analyze(snapshot: SiteSnapshot): Report {
  const facts = extractHtmlFacts(snapshot.html);
  const robots =
    snapshot.robots && snapshot.robots.ok ? parseRobots(snapshot.robots.text) : null;
  const path = new URL(snapshot.finalUrl).pathname || "/";
  const crawlers = evaluateCrawlers(robots, path);

  const categories = [
    buildFindability(snapshot, robots, crawlers),
    buildComprehension(facts),
    buildAccessibility(snapshot, facts),
  ];

  const scoreable = categories.filter((c) => c.score !== null);
  const totalWeight = scoreable.reduce((sum, c) => sum + c.weight, 0);
  const score =
    totalWeight === 0
      ? 0
      : Math.round(
          scoreable.reduce((sum, c) => sum + c.weight * (c.score as number), 0) / totalWeight,
        );

  const priorities = categories
    .flatMap((c) => c.findings)
    .filter((f) => f.weight > 0 && f.score < 1)
    .sort((a, b) => b.weight * (1 - b.score) - a.weight * (1 - a.score))
    .slice(0, 5);

  return {
    requestedUrl: snapshot.requestedUrl,
    finalUrl: snapshot.finalUrl,
    fetchedAt: new Date().toISOString(),
    durationMs: snapshot.responseTimeMs,
    score,
    grade: gradeFor(score),
    categories,
    crawlers,
    priorities,
  };
}
