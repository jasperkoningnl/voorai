import { CRAWLERS } from "@/lib/crawlers";
import { SITE, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/**
 * We flag sites that have no llms.txt, so we ship one. It is generated from
 * the same crawler list the checker uses, which keeps it from going stale.
 */
export function GET() {
  const body = `# ${SITE.name}

> ${SITE.tagline}

voorai controleert één webpagina op alles wat bepaalt of een AI-assistent
hem kan vinden, lezen en citeren: het crawlerbeleid in robots.txt, de
aanwezigheid van sitemap en llms.txt, de metadata en structured data, en
hoeveel van de inhoud er zonder JavaScript overblijft. Je krijgt een score
van 0 tot 100 met concrete, kopieerbare fixes.

Gratis, zonder account. Scans worden niet opgeslagen.

## Gebruik

- [Startpagina](${SITE_URL}/): plak een URL en start een scan
- Direct scannen via een deelbare link: ${SITE_URL}/?url=voorbeeld.nl

## API

POST ${SITE_URL}/api/scan
Content-Type: application/json
Body: {"url": "voorbeeld.nl"}

Antwoord: JSON met score, grade, categories (findability, comprehension,
accessibility), crawlers en priorities. Beperkt tot 12 scans per minuut per IP.

## Hoe er gescoord wordt

- Vindbaarheid (35%): mag een AI je site binnen, en weet hij wat er te halen valt
- Begrijpelijkheid (35%): kan een model vaststellen wat je pagina zegt
- Toegankelijkheid (30%): krijgt een crawler zonder browser je inhoud te zien

Het blokkeren van trainingscrawlers verlaagt de score bewust niet; dat is een
legitieme keuze die geen zichtbaarheid kost. Het blokkeren van zoek- en
gebruikerscrawlers verlaagt de score wel, omdat je daarmee uit AI-antwoorden
verdwijnt.

## Gecontroleerde crawlers

${CRAWLERS.map((c) => `- ${c.token} (${c.vendor}, ${c.purpose})`).join("\n")}

## Bron

- [Broncode op GitHub](https://github.com/jasperkoningnl/voorai)
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
