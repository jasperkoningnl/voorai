import { ScanForm } from "@/components/ScanForm";
import { CRAWLERS, PURPOSE_LABELS } from "@/lib/crawlers";
import type { CrawlerPurpose } from "@/lib/types";

const CHECKS = [
  {
    title: "Vindbaarheid",
    weight: "35%",
    body: "Welke AI-crawlers je robots.txt binnenlaat en welke niet, of je sitemap klopt en gevonden wordt, en of er een llms.txt ligt.",
  },
  {
    title: "Begrijpelijkheid",
    weight: "35%",
    body: "Titel, beschrijving, taal, canonical, koppenstructuur en structured data — alles waaruit een model afleidt wát je pagina eigenlijk beweert.",
  },
  {
    title: "Toegankelijkheid",
    weight: "30%",
    body: "Wat er van je pagina overblijft zonder JavaScript, hoeveel echte tekst er in de eerste respons zit, en of je jezelf per ongeluk op noindex hebt gezet.",
  },
];

function CrawlerList({ purpose }: { purpose: CrawlerPurpose }) {
  return (
    <div>
      <h3 className="text-sm font-medium">{PURPOSE_LABELS[purpose]}</h3>
      <ul className="mt-2 space-y-1">
        {CRAWLERS.filter((c) => c.purpose === purpose).map((crawler) => (
          <li key={crawler.token} className="font-mono text-xs text-muted">
            {crawler.token}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <a href="/" className="flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tracking-tight">voorai</span>
            <span className="hidden text-xs text-muted sm:inline">
              website-check voor AI-assistenten
            </span>
          </a>
          <nav className="flex items-center gap-5 text-sm text-muted">
            <a href="#uitleg" className="transition-colors hover:text-text">
              Uitleg
            </a>
            <a href="#crawlers" className="transition-colors hover:text-text">
              Crawlers
            </a>
            <a
              href="https://github.com/jasperkoningnl/voorai"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-text"
            >
              Broncode
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-border">
          {/* Fixed height so the grid stays behind the hero and does not bleed
              into the results, which render inside this same section. */}
          <div aria-hidden="true" className="grid-backdrop absolute inset-x-0 top-0 -z-10 h-[560px]" />
          {/* Wide enough for the results grid; the intro text stays narrow. */}
          <div className="mx-auto max-w-5xl px-5 py-16 sm:py-24">
            <div className="max-w-3xl">
              <p className="font-mono text-xs uppercase tracking-widest text-brand">
                Gratis · geen account · geen opslag
              </p>
              <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
                Is jouw site klaar voor AI?
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-muted">
                Steeds vaker landt er geen mens op je pagina, maar een crawler die er een antwoord
                van maakt. Plak je URL en zie precies wat GPTBot, ClaudeBot, PerplexityBot en
                Googlebot van je site kunnen maken — en welke fix het meeste oplevert.
              </p>
            </div>

            <ScanForm />
          </div>
        </section>

        <section id="uitleg" className="border-b border-border">
          <div className="mx-auto max-w-5xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">Wat er gecontroleerd wordt</h2>
            <p className="mt-2 max-w-2xl text-muted">
              Drie categorieën, elk met een eigen gewicht in de eindscore. Elk resultaat komt uit
              wat er daadwerkelijk over de lijn kwam — niets wordt geraden.
            </p>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {CHECKS.map((check) => (
                <article key={check.title} className="rounded-xl border border-border bg-surface p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-medium">{check.title}</h3>
                    <span className="font-mono text-xs text-muted">{check.weight}</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{check.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-border">
          <div className="mx-auto max-w-3xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">
              Dit is niet zomaar SEO in een nieuw jasje
            </h2>
            <div className="mt-5 space-y-5 leading-relaxed text-muted">
              <p>
                Een zoekmachine stuurt bezoekers naar je toe. Een AI-assistent leest je pagina,
                vat hem samen en geeft het antwoord zelf — jij komt er hooguit als bronvermelding
                onder te staan. Dat verschuift waar het op aankomt: niet je positie in een lijst,
                maar of je beweringen ondubbelzinnig genoeg staan om overgenomen te worden.
              </p>
              <p>
                Daar komt een praktisch probleem bij dat in gewone SEO nauwelijks meer speelt:{" "}
                <strong className="font-medium text-text">
                  vrijwel geen enkele AI-crawler voert JavaScript uit
                </strong>
                . Googlebot doet dat al jaren wel, dus een React-site die volledig in de browser
                wordt opgebouwd komt in Google gewoon terecht. GPTBot en ClaudeBot zien in
                hetzelfde geval een lege div. Je site kan uitstekend scoren in Google en
                tegelijkertijd volledig onzichtbaar zijn in ChatGPT.
              </p>
              <p>
                En dan is er de keuze die geen enkele SEO-tool voor je maakt: wie laat je binnen?
                Deze check behandelt dat als twee losse vragen. Trainingscrawlers blokkeren is een
                legitieme keuze die je niets aan zichtbaarheid kost — daar gaat hier dan ook geen
                punt vanaf. Zoekcrawlers blokkeren is iets heel anders: dan verdwijn je uit de
                antwoorden zelf. Veel sites doen het tweede terwijl ze het eerste bedoelden, met
                één te brede regel in robots.txt.
              </p>
            </div>
          </div>
        </section>

        <section id="crawlers" className="border-b border-border">
          <div className="mx-auto max-w-5xl px-5 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">
              De {CRAWLERS.length} crawlers die worden nagelopen
            </h2>
            <p className="mt-2 max-w-2xl text-muted">
              Voor elke crawler wordt je robots.txt geëvalueerd volgens RFC 9309: de specifiekste
              groep wint, en binnen die groep het langste matchende pad. Dus ook als je regels
              elkaar tegenspreken, zie je hier wat er werkelijk gebeurt.
            </p>
            <div className="mt-8 grid gap-8 sm:grid-cols-3">
              <CrawlerList purpose="search" />
              <CrawlerList purpose="user" />
              <CrawlerList purpose="training" />
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl px-5 py-10 text-sm text-muted">
        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <p>
            <span className="font-mono">voorai</span> · gebouwd om te controleren, niet om te
            verkopen. Er wordt niets van je scan opgeslagen.
          </p>
          <a
            href="https://github.com/jasperkoningnl/voorai"
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:text-text hover:underline"
          >
            Broncode op GitHub
          </a>
        </div>
      </footer>
    </>
  );
}
