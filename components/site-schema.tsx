/*
 * The studio as an entity, stated once in JSON-LD.
 *
 * A brand query is answered from whichever entity a search engine can assemble
 * about the name, so the three nodes here are one thing seen three ways: the
 * Organization, the Person who is the studio's founder, and the WebSite. They
 * are stitched together by `@id` rather than repeated, and `sameAs` carries the
 * profiles the studio itself controls — every URL in it was checked to resolve.
 *
 * The LinkedIn company page is not here yet: it does not exist. When it does,
 * it belongs in the Organization's `sameAs`, beside the GitHub org.
 */
const schema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@id": "https://aaen.studio/#organization",
      "@type": "Organization",
      alternateName: ["aaen studios", "aaen", "aaenz"],
      email: "elliot@aaenz.no",
      founder: { "@id": "https://aaen.studio/#elliot" },
      logo: {
        "@type": "ImageObject",
        url: "https://aaen.studio/assets/logo-mark.png",
      },
      name: "Aaen Studios",
      sameAs: [
        "https://github.com/aaen-studios",
        "https://ellipog.dev",
        "https://modrinth.com/user/Ellipog",
        "https://www.curseforge.com/members/ellipog/projects",
        "https://github.com/ellipog/armature",
        "https://github.com/ellipog/tenet",
        "https://github.com/ellipog/calx",
        "https://github.com/ellipog/calcite",
        "https://calxlang.com",
        "https://calcitemc.com",
        "https://github.com/aaen-studios/loom",
        "https://loom.rip",
        "https://aaenz.no",
      ],
      url: "https://aaen.studio/",
    },
    {
      "@id": "https://aaen.studio/#elliot",
      "@type": "Person",
      jobTitle: "Founder & Lead Engineer",
      name: "Elliot",
      sameAs: [
        "https://github.com/Ellipog",
        "https://www.linkedin.com/in/elliot-strand-aaen",
        "https://www.instagram.com/ellipog",
        "https://aaenz.no",
      ],
      worksFor: { "@id": "https://aaen.studio/#organization" },
    },
    {
      "@id": "https://aaen.studio/#website",
      "@type": "WebSite",
      alternateName: ["aaen", "aaenz"],
      inLanguage: "en",
      name: "aaen studios",
      publisher: { "@id": "https://aaen.studio/#organization" },
      url: "https://aaen.studio/",
    },
  ],
};

export default function SiteSchema() {
  return (
    <script
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      type="application/ld+json"
    />
  );
}
