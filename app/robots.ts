import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * We tell other sites not to block search crawlers, so we do not block them
 * either. The scan endpoint is excluded because it is an action, not content.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
