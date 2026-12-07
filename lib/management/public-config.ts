import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PublicConfig = {
  [key: string]: any;
  business: Record<string, any>;
  homepage: Record<string, any>;
  service_page: Record<string, any>;
  founders: Record<string, any>;
  commercial: Record<string, any>;
  payments: Record<string, any>;
  app_downloads: Record<string, any>;
  social: Record<string, string>;
};

export const DEFAULT_DEPOSIT_POLICY =
  "A 50% deposit is required prior to commencement of work on all services, with the remaining 50% balance settled in full prior to delivery and release of the finished task.";

const defaults: PublicConfig = {
  social: {},
  business: {
    name: "Academic Support Platform",
    legal_name: "Academic Support Platform",
    structure: "Partnership details pending owner confirmation",
    address: "55 Beeston Avenue, Mandara Harare Zimbabwe",
    target_markets: "",
    public_email: "",
    phone: "",
    whatsapp: "",
    canonical_url: "",
  },
  homepage: {
    eyebrow: "Academic support",
    headline: "Learning support, built around your goals.",
    description: "Contact us to discuss the learning support currently available.",
    pricing_note: "A written quote is required before any engagement or payment.",
    how_title: "How it works",
    step1_title: "Discuss",
    step1_body: "Tell us about your learning goals.",
    step2_title: "Agree scope",
    step2_body: "Confirm the scope and terms in writing.",
    step3_title: "Learn",
    step3_body: "Receive support while remaining the author of your work.",
  },
  service_page: {
    title: "Learning support services",
    description: "Contact us to discuss availability and scope.",
  },
  founders: {
    pardon_name: "Pardon Shumba",
    pardon_role: "Co-Founder — Social Work & Development",
    pardon_bio: "",
    pardon_email: "pardonshumba2021@gmail.com",
    pardon_phone: "+263 787 700 388",
    pardon_whatsapp: "263787700388",
    pardon_photo_url: "",
    pardon_video_url: "",
    pardon_gallery: [],
    pardon_videos: [],
    pardon_linkedin: "https://www.linkedin.com/in/pardon-shumba",
    pardon_facebook: "https://www.facebook.com/pardon.shumba.369973",
    pardon_instagram: "",
    pardon_x: "",
    pardon_tiktok: "",
    pardon_youtube: "",
    pardon_github: "",
    pardon_website: "",
    pardon_links: [],
    tatenda_name: "Tatenda Makuvaza",
    tatenda_role: "Co-Founder — Forensic Accounting & Data Analysis",
    tatenda_bio: "",
    tatenda_email: "tatendamakuvaza3@gmail.com",
    tatenda_phone: "+263 782 514 255",
    tatenda_whatsapp: "263782514255",
    tatenda_photo_url: "",
    tatenda_video_url: "",
    tatenda_gallery: [],
    tatenda_videos: [],
    tatenda_linkedin: "https://www.linkedin.com/in/tatenda-makuvaza-27744527b",
    tatenda_facebook: "https://www.facebook.com/share/1Fk9XyAFqj/?mibextid=wwXIfr",
    tatenda_instagram: "",
    tatenda_x: "",
    tatenda_tiktok: "https://www.tiktok.com/@tatmansinghmaxhal?_r=1&_t=ZS-9BttAQ8yBV6",
    tatenda_youtube: "",
    tatenda_github: "",
    tatenda_website: "",
    tatenda_links: [],
  },
  commercial: {
    quote_validity_days: 14,
    deposit_mode: DEFAULT_DEPOSIT_POLICY,
    turnaround_rule: "Agree timing in the written quote.",
    refund_rule: "Refund terms must be confirmed in the written agreement.",
    revision_rule: "Agree any revision scope in the written quote.",
  },
  payments: {
    headline: "Accepted payment methods",
    intro:
      "Payments are accepted via manual reference after you receive a written quote and official invoice. Use your invoice number as your payment reference, then share proof of payment via WhatsApp or email for verification and an official receipt.",
    currencies: "USD, ZWG (ZiG), ZAR, EUR, GBP",
    instructions:
      "Request a written quote first. Never share your PIN, password, OTP, or full card number with anyone.",
    account_holder_note:
      "Verify exact account name and number on your issued invoice before sending funds.",
    posb_usd_account: "",
    posb_zwg_account: "",
    ecocash_account: "",
    innbucks_account: "",
    onemoney_account: "",
    other_methods:
      "International bank transfers and other approved arrangements can be quoted on request.",
  },
  app_downloads: {
    android_apk_url: "",
    ios_store_url: "",
    windows_installer_url: "",
    macos_installer_url: "",
  },
};

export async function publicConfig(): Promise<PublicConfig> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("workspace_settings")
      .select("key,value")
      .in("key", Object.keys(defaults));
    const result: PublicConfig = {
      ...defaults,
      business: { ...defaults.business },
      homepage: { ...defaults.homepage },
      service_page: { ...defaults.service_page },
      founders: { ...defaults.founders },
      commercial: { ...defaults.commercial },
      payments: { ...defaults.payments },
      app_downloads: { ...defaults.app_downloads },
      social: { ...defaults.social },
    };
    for (const row of data || []) {
      if (row?.key in result && row.value && typeof row.value === "object") {
        result[row.key] = { ...result[row.key], ...row.value };
      }
    }
    if (
      /^contact the partnership for current availability\.?$/i.test(
        String(result.business?.target_markets || "").trim(),
      )
    ) {
      result.business.target_markets = "";
    }
    return result;
  } catch {
    return defaults;
  }
}

export function whatsappLink(b: PublicConfig["business"]) {
  const n = String(b.whatsapp || "").replace(/\D/g, "");
  return n ? `https://wa.me/${n}` : null;
}

export async function publishedPolicy(type: string) {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("policies")
      .select("id,type,version,title,content,effective_date")
      .eq("type", type)
      .eq("is_active", true)
      .order("effective_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}
