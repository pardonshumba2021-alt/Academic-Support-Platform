import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform-5gfn.vercel.app"
  ).replace(/\/+$/, "");

  const now = new Date();
  const routes: MetadataRoute.Sitemap = [
    "",
    "/services",
    "/founders",
    "/integrity-policy",
    "/resources",
    "/faq",
    "/contact",
    "/payments",
    "/ai",
    "/download",
    "/testimonials",
    "/plagiarism-checker",
    "/privacy",
    "/terms",
    "/accessibility",
  ].map((r) => ({ url: `${base}${r}`, lastModified: now }));

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = createClient(url, key);
      const { data: services } = await supabase
        .from("services")
        .select("slug,title,created_at,sort_order")
        .eq("is_active", true)
        .order("sort_order")
        .order("title");

      if (services) {
        const seen = new Set<string>();
        for (const s of services) {
          const normTitle = String(s.title || "")
            .trim()
            .toLowerCase()
            .replace(/s$/, "");
          if (normTitle && seen.has(normTitle)) continue;
          if (normTitle) seen.add(normTitle);
          routes.push({
            url: `${base}/services/${s.slug}`,
            lastModified: s.created_at ? new Date(s.created_at) : now,
          });
        }
      }
    }
  } catch {
    /* Graceful fallback to static route list */
  }
  return routes;
}
