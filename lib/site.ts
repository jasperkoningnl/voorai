/**
 * Vercel exposes the deployment host but not a canonical origin, so a project
 * URL wins when it is set and the preview host is the fallback.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;

  return "http://localhost:3000";
}

export const SITE_URL = resolveSiteUrl();

export const SITE = {
  name: "voorai",
  title: "voorai — is jouw site klaar voor AI?",
  tagline: "Controleer of AI-assistenten je website kunnen vinden, lezen en citeren.",
  description:
    "Plak een URL en zie in één oogopslag wat GPTBot, ClaudeBot, PerplexityBot en Googlebot van je site maken: wie je binnenlaat, wat er zonder JavaScript overblijft, en welke fixes het meest opleveren.",
} as const;
