/**
 * My profiles on other sites. The knowledge graph at /graph shows each one as
 * a node that wears the mark of its service.
 *
 * A new service needs its mark in `components/graph/service-glyphs.ts`; the
 * type check fails until it has one.
 */
export type ProfileService = "x" | "github" | "pinterest" | "linkedin";

export interface Profile {
  service: ProfileService;
  /** The name of the service, as the service writes it. */
  name: string;
  handle: string;
  href: string;
  /**
   * What the service is, in plain words. The search by meaning reads it, so
   * that "twitter" or "repositories" finds the profile. The page does not show it.
   */
  about: string;
}

export const profiles: Profile[] = [
  {
    service: "x",
    name: "X",
    handle: "@vlad_kvlchk",
    href: "https://x.com/vlad_kvlchk",
    about: "My profile on X, the social network that was Twitter: posts and threads.",
  },
  {
    service: "github",
    name: "GitHub",
    handle: "@vladkvlchk",
    href: "https://github.com/vladkvlchk",
    about: "My profile on GitHub: repositories with the source code of my projects.",
  },
  {
    service: "pinterest",
    name: "Pinterest",
    handle: "@prostoandrei9",
    href: "https://www.pinterest.com/prostoandrei9/",
    about: "My profile on Pinterest: boards of saved pictures.",
  },
  {
    service: "linkedin",
    name: "LinkedIn",
    handle: "in/vladkvlchk",
    href: "https://www.linkedin.com/in/vladkvlchk/",
    about:
      "My profile on LinkedIn: my work experience and career, like a resume or CV. Recruiters and employers can contact me there.",
  },
];
