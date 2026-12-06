import type { Metadata } from "next";
import { publicConfig } from "@/lib/management/public-config";
import DownloadPageClient from "@/components/pwa/DownloadPageClient";

export const metadata: Metadata = {
  title: "Download App — Android, iOS, Windows & Mac",
  description:
    "Install the Academic Support Platform app on Android, iPhone/iPad, Windows, and macOS for fast order tracking, file uploads & downloads, and notifications.",
};

export default async function DownloadPage() {
  const cfg = await publicConfig();
  const brandName = String(cfg.business?.name || "Academic Support Platform").trim();
  const storeUrls = {
    android_apk_url: String(cfg.app_downloads?.android_apk_url || "").trim() || undefined,
    ios_store_url: String(cfg.app_downloads?.ios_store_url || "").trim() || undefined,
    windows_installer_url: String(cfg.app_downloads?.windows_installer_url || "").trim() || undefined,
    macos_installer_url: String(cfg.app_downloads?.macos_installer_url || "").trim() || undefined,
  };
  return <DownloadPageClient brandName={brandName} storeUrls={storeUrls} />;
}
