import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform.vercel.app";
  return ["/", "/services", "/founders", "/resources", "/faq", "/contact", "/integrity-policy", "/privacy", "/terms", "/payments", "/testimonials", "/plagiarism-checker", "/accessibility", "/ai"].map(p => ({ url: base + p, lastModified: new Date() }));
}
