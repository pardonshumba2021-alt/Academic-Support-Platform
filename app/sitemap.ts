import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform-5gfn.vercel.app";
  const routes = [
    "",
    "/services",
    "/founders",
    "/integrity-policy",
    "/resources",
    "/faq",
    "/contact",
    "/payments",
    "/ai",
    "/testimonials",
    "/plagiarism-checker",
    "/privacy",
    "/terms",
    "/accessibility",
  ].map((r) => ({ url: `${base}${r}`, lastModified: new Date() }));

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = createClient(url, key);
      const { data: services } = await supabase
        .from("services")
        .select("slug,updated_at")
        .eq("is_active", true);
      if (services) {
        for (const s of services) {
          routes.push({
            url: `${base}/services/${s.slug}`,
            lastModified: s.updated_at ? new Date(s.updated_at) : new Date(),
          });
        }
      }
    }
  } catch {
    /* Graceful fallback to static route list */
  }
  return routes;
}
