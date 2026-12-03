import type { Metadata } from "next";
import "./globals.css";
import "./workspace.css";
import PublicChrome from "@/components/PublicChrome";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "ACADEMIC SUPPORT PLATFORM — Learn with confidence. Study with integrity.", template: "%s | ACADEMIC SUPPORT PLATFORM" },
  description: "Academic support platform founded by Pardon Shumba & Tatenda Makuvaza. Learning-support services and guidance for student-authored work. Services, business details, and external integrations require owner approval.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform.vercel.app"),
  openGraph: { title: "ACADEMIC SUPPORT PLATFORM", description: "Learn with confidence. Study with integrity.", type: "website" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let socialLinks: any = undefined;
  try {
    if(process.env.WORKSPACE_DESIGN_PREVIEW === "true") throw new Error("Preview: no live configuration loaded");
    const supabase = createClient();
    const { data } = await supabase.from("site_settings").select("value").eq("key", "social_links").single();
    socialLinks = data?.value;
  } catch {}
  return (
    <html lang="en">
      <body>
        <PublicChrome socialLinks={socialLinks}>{children}</PublicChrome>
      </body>
    </html>
  );
}
