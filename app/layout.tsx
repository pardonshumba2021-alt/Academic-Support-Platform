import {publicConfig} from '@/lib/management/public-config';
import type { Metadata } from "next";
import "./globals.css";
import "./workspace.css";
import PublicChrome from "@/components/PublicChrome";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata():Promise<Metadata>{const c=await publicConfig();return {title:{default:c.business.name,template:`%s | ${c.business.name}`},description:c.homepage.description,metadataBase:new URL(c.business.canonical_url||'https://academic-support-platform-5gfn.vercel.app'),openGraph:{title:c.business.name,description:c.homepage.description,type:'website'}}}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const configuration=await publicConfig();
  const socialLinks=configuration.social;
  return (
    <html lang="en">
      <body>
        <PublicChrome socialLinks={socialLinks} business={configuration.business}>{children}</PublicChrome>
      </body>
    </html>
  );
}
