/**
 * Facts about the site and its author that more than one file needs.
 *
 * Search engines read them in the page titles, the canonical links, the
 * sitemap, robots.txt and the structured data of the home page.
 */
export const site = {
  /**
   * The address of the site, without a slash at the end. When the site moves
   * to its own domain, this is the one line to change.
   */
  url: "https://vladyslav-kovalchuk.vercel.app",
  author: "Vladyslav Kovalchuk",
  role: "Frontend Engineer",
  description:
    "Frontend engineer focused on building reliable, performant interfaces for complex products.",
  /**
   * The author's profile pages on other sites: the ones the footer links to.
   * They tell a search engine that those profiles and this site are one person.
   */
  profiles: [
    "https://github.com/vladkvlchk",
    "https://www.linkedin.com/in/vladkvlchk",
    "https://www.codewars.com/users/vladkvlchk",
  ],
} as const;
