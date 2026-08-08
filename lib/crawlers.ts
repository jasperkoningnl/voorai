import type { CrawlerPurpose } from "./types";

export interface CrawlerInfo {
  token: string;
  vendor: string;
  purpose: CrawlerPurpose;
  /** One line on what blocking this crawler actually costs you. */
  consequence: string;
  docs?: string;
}

/**
 * The crawlers worth having an opinion about. Split by purpose, because the
 * trade-off differs sharply: blocking a training crawler keeps your work out
 * of a model, blocking a search crawler makes you invisible in AI answers, and
 * blocking a user-triggered fetcher breaks links your own visitors paste.
 */
export const CRAWLERS: CrawlerInfo[] = [
  {
    token: "GPTBot",
    vendor: "OpenAI",
    purpose: "training",
    consequence: "Je content wordt niet gebruikt om OpenAI-modellen te trainen.",
    docs: "https://platform.openai.com/docs/bots",
  },
  {
    token: "OAI-SearchBot",
    vendor: "OpenAI",
    purpose: "search",
    consequence: "Je verschijnt niet in ChatGPT Search-resultaten.",
    docs: "https://platform.openai.com/docs/bots",
  },
  {
    token: "ChatGPT-User",
    vendor: "OpenAI",
    purpose: "user",
    consequence: "ChatGPT kan je pagina niet ophalen als een gebruiker de link deelt.",
    docs: "https://platform.openai.com/docs/bots",
  },
  {
    token: "ClaudeBot",
    vendor: "Anthropic",
    purpose: "training",
    consequence: "Je content wordt niet gebruikt om Claude te trainen.",
    docs: "https://support.anthropic.com/en/articles/8896518",
  },
  {
    token: "Claude-SearchBot",
    vendor: "Anthropic",
    purpose: "search",
    consequence: "Je verschijnt niet in de zoekresultaten die Claude gebruikt.",
    docs: "https://support.anthropic.com/en/articles/8896518",
  },
  {
    token: "Claude-User",
    vendor: "Anthropic",
    purpose: "user",
    consequence: "Claude kan je pagina niet ophalen als een gebruiker erom vraagt.",
    docs: "https://support.anthropic.com/en/articles/8896518",
  },
  {
    token: "PerplexityBot",
    vendor: "Perplexity",
    purpose: "search",
    consequence: "Je wordt niet geïndexeerd voor Perplexity-antwoorden.",
    docs: "https://docs.perplexity.ai/guides/bots",
  },
  {
    token: "Perplexity-User",
    vendor: "Perplexity",
    purpose: "user",
    consequence: "Perplexity kan je pagina niet live ophalen voor een gebruiker.",
    docs: "https://docs.perplexity.ai/guides/bots",
  },
  {
    token: "Google-Extended",
    vendor: "Google",
    purpose: "training",
    consequence:
      "Je content wordt niet gebruikt voor Gemini-training. Je gewone Google-ranking verandert hier niet door.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers",
  },
  {
    token: "Googlebot",
    vendor: "Google",
    purpose: "search",
    consequence:
      "Je verdwijnt uit Google Zoeken én uit AI Overviews. Dit is bijna nooit wat je wilt.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers",
  },
  {
    token: "Bingbot",
    vendor: "Microsoft",
    purpose: "search",
    consequence: "Je verdwijnt uit Bing en daarmee uit Microsoft Copilot.",
    docs: "https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0",
  },
  {
    token: "Applebot-Extended",
    vendor: "Apple",
    purpose: "training",
    consequence: "Je content wordt niet gebruikt voor Apple Intelligence-training.",
    docs: "https://support.apple.com/en-us/119829",
  },
  {
    token: "meta-externalagent",
    vendor: "Meta",
    purpose: "training",
    consequence: "Je content wordt niet gebruikt voor Meta AI-training.",
    docs: "https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/",
  },
  {
    token: "CCBot",
    vendor: "Common Crawl",
    purpose: "training",
    consequence:
      "Je valt buiten de Common Crawl-dataset, die door vrijwel elke modelbouwer wordt gebruikt.",
    docs: "https://commoncrawl.org/ccbot",
  },
  {
    token: "Amazonbot",
    vendor: "Amazon",
    purpose: "search",
    consequence: "Je bent niet vindbaar voor Amazon Alexa en Rufus.",
    docs: "https://developer.amazon.com/amazonbot",
  },
  {
    token: "Bytespider",
    vendor: "ByteDance",
    purpose: "training",
    consequence: "Je content wordt niet gebruikt voor ByteDance-modellen.",
  },
  {
    token: "MistralAI-User",
    vendor: "Mistral",
    purpose: "user",
    consequence: "Le Chat kan je pagina niet ophalen voor een gebruiker.",
  },
  {
    token: "DuckAssistBot",
    vendor: "DuckDuckGo",
    purpose: "search",
    consequence: "Je wordt niet gebruikt voor DuckDuckGo's AI-antwoorden.",
  },
];

export const PURPOSE_LABELS: Record<CrawlerPurpose, string> = {
  training: "Training",
  search: "Zoeken & indexeren",
  user: "Op verzoek van gebruiker",
};

export const PURPOSE_DESCRIPTIONS: Record<CrawlerPurpose, string> = {
  training:
    "Halen content op om modellen mee te trainen. Blokkeren is een legitieme keuze — het kost je geen zichtbaarheid.",
  search:
    "Bouwen de index waaruit AI-assistenten citeren. Blokkeren betekent dat je niet genoemd wordt in antwoorden.",
  user: "Halen een pagina live op omdat een gebruiker erom vraagt. Blokkeren breekt links die mensen zelf delen.",
};
