import type { MetadataRoute } from "next";
import { site } from "@/data/site";

/**
 * /robots.txt: every crawler may read every page, and this is where the
 * sitemap is.
 *
 * /graph is not named here on purpose. Its own `noindex` tag keeps it out of
 * search results, and a crawler must be free to read the page to see that tag.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
