import { site } from "@/data/site";

const website = `${site.url}/#website`;
const author = `${site.url}/#author`;

/**
 * What the home page says to a search engine, in the vocabulary of schema.org:
 * the site has a name, the home page is the profile of one person, and that
 * person is the same one as on the profiles in `site.profiles`.
 */
const data = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": website,
      url: site.url,
      name: site.author,
      inLanguage: "en",
    },
    {
      "@type": "ProfilePage",
      url: site.url,
      isPartOf: { "@id": website },
      mainEntity: { "@id": author },
    },
    {
      "@type": "Person",
      "@id": author,
      name: site.author,
      url: site.url,
      image: `${site.url}/me.png`,
      jobTitle: site.role,
      description: site.description,
      knowsAbout: ["React", "TypeScript", "Next.js"],
      sameAs: site.profiles,
    },
  ],
};

/** Structured data about the author, as JSON-LD. It draws nothing on the page. */
export function AuthorStructuredData() {
  return (
    <script
      type="application/ld+json"
      // "<" is escaped so that no text in the data can close the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
