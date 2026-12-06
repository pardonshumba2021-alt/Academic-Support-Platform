import { publicConfig } from "@/lib/management/public-config";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./workspace.css";
import PublicChrome from "@/components/PublicChrome";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const FALLBACK_URL = "https://academic-support-platform-5gfn.vercel.app";

function safeBaseUrl(raw: unknown): URL {
  try {
    const candidate = String(raw || "").trim() || process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_URL;
    return new URL(candidate);
  } catch {
    return new URL(FALLBACK_URL);
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const c = await publicConfig();
  return {
    title: { default: c.business.name, template: `%s | ${c.business.name}` },
    description: c.homepage.description,
    metadataBase: safeBaseUrl(c.business.canonical_url),
    icons: { icon: "/favicon.svg" },
    manifest: "/manifest.json",
    openGraph: {
      title: c.business.name,
      description: c.homepage.description,
      type: "website",
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const configuration = await publicConfig();
  const socialLinks = configuration.social;
  return (
    <html lang="en">
      <body>
        <PublicChrome
          socialLinks={socialLinks}
          business={configuration.business}
          founders={configuration.founders}
        >
          {children}
        </PublicChrome>
      </body>
    </html>
  );
}
