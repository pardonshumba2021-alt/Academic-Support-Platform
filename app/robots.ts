import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform-5gfn.vercel.app";
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard/",
        "/admin/",
        "/finance/",
        "/manage/",
        "/tutor/",
        "/reviewer/",
        "/design-preview",
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
