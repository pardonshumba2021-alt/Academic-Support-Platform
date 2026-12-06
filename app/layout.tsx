import { publicConfig } from "@/lib/management/public-config";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./workspace.css";
import PublicChrome from "@/components/PublicChrome";
import { InstallAppProvider } from "@/components/pwa/InstallAppProvider";
import LiveSiteTracker from "@/components/analytics/LiveSiteTracker";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#0a1e31",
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
    applicationName: "Academic Support Platform",
    metadataBase: safeBaseUrl(c.business.canonical_url),
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: {
      capable: true,
      title: "ASP App",
      statusBarStyle: "black-translucent",
    },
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
        <InstallAppProvider>
          <LiveSiteTracker />
          <PublicChrome
            socialLinks={socialLinks}
            business={configuration.business}
            founders={configuration.founders}
          >
            {children}
          </PublicChrome>
        </InstallAppProvider>
      </body>
    </html>
  );
}
