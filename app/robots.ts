import type { MetadataRoute } from "next";

/*
 * There is no robots.txt in `public/`; this route is it. Only /admin is fenced off
 * (it also carries its own noindex), and the sitemap is declared so crawlers find
 * the homepage without guessing.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/admin",
    },
    sitemap: "https://aaen.studio/sitemap.xml",
  };
}
