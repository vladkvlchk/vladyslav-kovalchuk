import type { MetadataRoute } from "next";
import { cases } from "@/data/cases";
import { posts } from "@/data/posts";
import { site } from "@/data/site";
import { skills } from "@/data/skills";

/**
 * /sitemap.xml: the pages that search engines are welcome to index.
 *
 * Only a post has a date in the data, so only a post gets `lastModified`.
 * A made-up date is worse than none: a search engine that catches one stops
 * trusting the field. /graph is not here: it is unlisted for now.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const at = (path: string) => `${site.url}${path}`;
  return [
    { url: site.url },
    { url: at("/cases") },
    ...cases.map((study) => ({ url: at(`/cases/${study.slug}`) })),
    { url: at("/blog") },
    ...posts.map((post) => ({ url: at(`/blog/${post.slug}`), lastModified: post.date })),
    { url: at("/skills") },
    ...skills.map((skill) => ({ url: at(`/skills/${skill.slug}`) })),
    { url: at("/hire") },
  ];
}
