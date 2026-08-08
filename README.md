# voorai

**Is jouw site klaar voor AI?** Plak een URL en zie wat AI-assistenten van je website
kunnen maken: wie je binnenlaat, wat er zonder JavaScript overblijft, en welke fix
het meeste oplevert.

Geen account, geen opslag, geen API-keys. Eén pagina per scan.

## Waarom

Een zoekmachine stuurt bezoekers naar je toe. Een AI-assistent leest je pagina, vat
hem samen en geeft het antwoord zelf. Dat verschuift waar het op aankomt — en het legt
één probleem bloot dat in gewone SEO nauwelijks meer speelt: **vrijwel geen enkele
AI-crawler voert JavaScript uit.** Googlebot doet dat al jaren wel, dus een
client-side gerenderde site komt in Google gewoon terecht. GPTBot en ClaudeBot zien
in hetzelfde geval een lege `<div>`.

Daarnaast maakt vrijwel geen enkele tool onderscheid tussen twee heel verschillende
keuzes in je `robots.txt`:

- **Trainingscrawlers blokkeren** (GPTBot, ClaudeBot, CCBot, Google-Extended) is een
  legitieme keuze die je geen zichtbaarheid kost. Daar gaat hier dan ook geen punt vanaf.
- **Zoekcrawlers blokkeren** (OAI-SearchBot, PerplexityBot, Googlebot) betekent dat je
  uit de antwoorden zélf verdwijnt. Dat kost wel punten.

Veel sites doen per ongeluk het tweede terwijl ze het eerste bedoelden, met één te
brede regel.

## Wat er gecontroleerd wordt

| Categorie | Gewicht | Inhoud |
| --- | --- | --- |
| Vindbaarheid | 35% | `robots.txt`, crawlerbeleid per bot, sitemap, `llms.txt` |
| Begrijpelijkheid | 35% | titel, description, `lang`, canonical, koppen, JSON-LD, Open Graph, alt-teksten |
| Toegankelijkheid | 30% | HTTP-status, content zonder JavaScript, tekst/code-ratio, landmarks, `noindex`, redirects, responstijd |

De score is 0–100 met een cijfer A–F. Elk resultaat komt uit wat er daadwerkelijk over
de lijn kwam; er wordt niets geraden.

## Architectuur

De interessante logica zit in `lib/` en is puur — netwerk erin, rapport eruit — zodat
alles zonder mock-server te testen is.

```
lib/robots.ts      robots.txt-parser en -matcher volgens RFC 9309
lib/safe-fetch.ts  SSRF-guard: schema, poort, DNS-resolutie, redirect-hops
lib/html.ts        HTML naar feiten (metadata, JSON-LD, woordtelling, SPA-detectie)
lib/analyze.ts     feiten naar rapport: findings, gewichten, score, prioriteiten
lib/scan.ts        orkestratie: pagina + robots.txt + llms.txt + sitemap ophalen
lib/crawlers.ts    de crawler-catalogus, ingedeeld naar doel
```

### robots.txt volgens RFC 9309

De matcher implementeert de regels die naïeve parsers misslaan:

- Opeenvolgende `User-agent`-regels vormen samen één groep.
- De **specifiekste** matchende groep wint; `*` telt alleen als geen enkele
  specifieke token matcht.
- Binnen een groep wint het **langste** matchende pad, ongeacht de volgorde in het
  bestand, en bij gelijke lengte wint `Allow`.
- `*` en `$` in paden worden ondersteund; een lege `Disallow:` is geen beperking.

Zo zie je wat er werkelijk gebeurt, ook als je regels elkaar tegenspreken.

### SSRF

De te scannen URL komt van de bezoeker, dus elk verzoek is een SSRF-poging tot het
tegendeel bewezen is. Alleen `http`/`https` op poort 80/443; de hostnaam wordt
opgezocht en elk adres in privé- of gereserveerde ruimte wordt geweigerd
(inclusief `169.254.169.254` en IPv4-mapped IPv6); redirects worden handmatig gevolgd
zodat **elke hop** opnieuw door dezelfde controle gaat. Respons is begrensd op 3 MB,
5 redirects en 12 seconden.

## API

```bash
curl -X POST https://<jouw-deployment>/api/scan \
  -H 'content-type: application/json' \
  -d '{"url":"voorbeeld.nl"}'
```

Antwoord: JSON met `score`, `grade`, `categories`, `crawlers` en `priorities`.
Begrensd op 12 scans per minuut per IP (best-effort, per serverless-instantie).

Een scan is ook deelbaar als link: `/?url=voorbeeld.nl` start hem direct.

## Ontwikkelen

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # vitest
npm run typecheck
npm run build
```

Next.js 16 (App Router), React 19, Tailwind CSS v4, TypeScript. De enige runtime-
dependency naast het framework is `node-html-parser`.

## Deployen

Werkt out of the box op Vercel; er zijn geen verplichte environment-variabelen.
Optioneel:

| Variabele | Effect |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin voor metadata, `robots.txt` en `sitemap.xml`. Zonder deze waarde wordt de Vercel-deployment-URL gebruikt. |

## Dogfooding

De site voldoet aan zijn eigen check: eigen `robots.txt`, `sitemap.xml`, `llms.txt`
(gegenereerd uit dezelfde crawler-lijst als de checker, zodat hij niet verjaart),
JSON-LD, volledige metadata en server-side gerenderde HTML.

## Licentie

MIT
