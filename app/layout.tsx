import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AIChatbot from "@/components/AIChatbot";
import WhatsAppButton from "@/components/WhatsAppButton";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: { default: "ACADEMIC SUPPORT PLATFORM — Learn with confidence. Study with integrity.", template: "%s | ACADEMIC SUPPORT PLATFORM" },
  description: "Academic support platform founded by Pardon Shumba & Tatenda Makuvaza. Tutoring, research guidance, statistics, study skills — student-authored only. EcoCash, InnBucks, bank transfer. Serving students worldwide.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://academic-support-platform.vercel.app"),
  openGraph: { title: "ACADEMIC SUPPORT PLATFORM", description: "Learn with confidence. Study with integrity.", type: "website" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let socialLinks: any = undefined;
  try {
    const supabase = createClient();
    const { data } = await supabase.from("site_settings").select("value").eq("key", "social_links").single();
    socialLinks = data?.value;
  } catch {}
  return (
    <html lang="en">
      <body>
        <Header socialLinks={socialLinks} />
        <main id="main">{children}</main>
        <Footer socialLinks={socialLinks} />
        <AIChatbot />
        <WhatsAppButton />
      </body>
    </html>
  );
}
