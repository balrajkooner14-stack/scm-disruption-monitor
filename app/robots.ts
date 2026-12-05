import type { MetadataRoute } from "next"

// The app stays out of search engines permanently; the marketing website is
// what gets indexed. See also robots metadata in app/layout.tsx.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  }
}
