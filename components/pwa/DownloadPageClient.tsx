"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Download,
  Smartphone,
  Laptop,
  Monitor,
  CheckCircle2,
  Share,
  PlusSquare,
  MoreVertical,
  Bell,
  FolderLock,
  WifiOff,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { useInstallApp } from "./InstallAppProvider";

type StoreUrls = {
  android_apk_url?: string;
  ios_store_url?: string;
  windows_installer_url?: string;
  macos_installer_url?: string;
};

export default function DownloadPageClient({
  brandName,
  storeUrls,
}: {
  brandName: string;
  storeUrls: StoreUrls;
}) {
  const { platform, canPrompt, installed, triggerInstall } = useInstallApp();
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleOneTapInstall() {
    setBusy(true);
    setStatusMsg("");
    const result = await triggerInstall();
    setBusy(false);
    if (result === "accepted") {
      setStatusMsg("Awesome! The ASP App is installing on your device now.");
    } else if (result === "dismissed") {
      setStatusMsg("Install dismissed — you can tap Install again anytime or follow your device steps below.");
    } else {
      setStatusMsg("Use the 2-step guide highlighted for your device below to add ASP as a standalone app.");
    }
  }

  const platformLabel: Record<string, string> = {
    android: "Android",
    ios: "iPhone / iPad (iOS)",
    windows: "Windows PC",
    macos: "Mac (macOS)",
    linux: "Linux Desktop",
    unknown: "Your Device",
  };

  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-navy to-navy-light text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 md:py-20 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-8">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber bg-amber/15 border border-amber/40 px-3 py-1 rounded-full">
              <Download className="w-3.5 h-3.5" /> Official Installable App · Android · iOS · Windows · Mac
            </span>
            <h1 className="text-3xl md:text-5xl font-bold mt-4 leading-tight">
              Download the {brandName} App
            </h1>
            <p className="text-white/80 text-base md:text-lg mt-4 max-w-2xl">
              Install ASP directly onto your phone, tablet, laptop, or desktop. Submit orders,
              upload &amp; download documents (PDF, Word, Excel, CSV, photos), track your ASP Order
              ID, and receive instant notifications — in a fast, full-screen standalone app.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-7">
              {installed ? (
                <span className="inline-flex items-center gap-2 bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 px-5 py-3 rounded-full font-bold">
                  <CheckCircle2 className="w-5 h-5" /> ASP App is already installed on this device
                </span>
              ) : canPrompt ? (
                <button
                  type="button"
                  onClick={handleOneTapInstall}
                  disabled={busy}
                  className="inline-flex items-center gap-2 bg-amber text-navy px-6 py-3.5 rounded-full font-bold shadow-lg hover:brightness-105 transition disabled:opacity-60"
                >
                  <Download className="w-5 h-5" />
                  {busy ? "Opening installer…" : `Install App for ${platformLabel[platform]}`}
                </button>
              ) : (
                <a
                  href={`#platform-${platform === "unknown" || platform === "linux" ? "android" : platform}`}
                  className="inline-flex items-center gap-2 bg-amber text-navy px-6 py-3.5 rounded-full font-bold shadow-lg hover:brightness-105 transition"
                >
                  <Download className="w-5 h-5" />
                  Get App for {platformLabel[platform]}
                </a>
              )}
              <Link
                href="/register"
                className="inline-flex items-center gap-2 border border-white/40 px-5 py-3.5 rounded-full font-semibold hover:bg-white/10 transition"
              >
                Create Student Account
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 border border-white/25 px-5 py-3.5 rounded-full text-sm text-white/90 hover:bg-white/10 transition"
              >
                Sign in
              </Link>
            </div>

            {statusMsg && (
              <p
                role="status"
                className="mt-4 inline-block rounded-lg bg-white/10 border border-white/25 px-4 py-2 text-sm text-amber"
              >
                {statusMsg}
              </p>
            )}
            <p className="text-xs text-white/60 mt-4">
              Detected device: <strong className="text-white/90">{platformLabel[platform]}</strong>{" "}
              · Zero app-store wait · Always stays automatically up to date · ~2 MB lightweight install
            </p>
          </div>

          <div className="md:col-span-4 flex justify-center">
            <div className="rounded-3xl bg-white/10 border border-white/20 p-6 text-center backdrop-blur-sm max-w-xs w-full shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/icon-192.png"
                alt="ASP App Icon"
                width={96}
                height={96}
                className="w-24 h-24 rounded-2xl mx-auto shadow-xl border border-amber/40"
              />
              <p className="font-bold text-lg mt-4">ASP Mobile &amp; Desktop</p>
              <p className="text-xs text-white/75 mt-1">Progressive Web App (PWA) · v1.0</p>
              <div className="grid grid-cols-2 gap-2 mt-4 text-[11px] text-white/85">
                <div className="rounded-lg bg-white/10 py-1.5 px-2">Android</div>
                <div className="rounded-lg bg-white/10 py-1.5 px-2">iOS / iPadOS</div>
                <div className="rounded-lg bg-white/10 py-1.5 px-2">Windows 10/11</div>
                <div className="rounded-lg bg-white/10 py-1.5 px-2">macOS</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits bar */}
      <section className="bg-slate-50 border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: FolderLock,
              title: "Upload & Download Files",
              text: "Send & receive PDF, Word, Excel, CSV, PowerPoint, photos, and ZIP archives up to 50 MB.",
            },
            {
              icon: Bell,
              title: "Real-Time Notifications",
              text: "Instant alerts when new orders arrive or when completed work is uploaded for download.",
            },
            {
              icon: ShieldCheck,
              title: "Private & Encrypted",
              text: "HTTPS security with row-level permissions and expiring signed download links.",
            },
            {
              icon: WifiOff,
              title: "Offline-Aware & Fast",
              text: "Launches straight from your home screen, Start menu, or Mac Dock without browser clutter.",
            },
          ].map((f) => (
            <div key={f.title} className="bg-white rounded-xl border border-slate-200 p-4 flex gap-3">
              <span className="w-9 h-9 rounded-lg bg-teal/10 text-teal flex items-center justify-center shrink-0">
                <f.icon className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-bold text-navy text-sm">{f.title}</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4 Platform Cards */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="text-2xl md:text-3xl font-bold text-navy text-center">
          Choose Your Platform
        </h2>
        <p className="text-slate-600 text-center text-sm mt-2 max-w-2xl mx-auto">
          ASP installs directly from your browser as a real standalone application on every major
          operating system — no third-party bloat or manual updates required.
        </p>

        <div className="grid md:grid-cols-2 gap-6 mt-8">
          {/* Android */}
          <article
            id="platform-android"
            className={`rounded-2xl border p-6 bg-white shadow-sm ${
              platform === "android" ? "border-teal ring-2 ring-teal/20" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="font-bold text-lg text-navy">Android Phones &amp; Tablets</h3>
                  <p className="text-xs text-slate-500">Chrome · Edge · Samsung Internet · Brave</p>
                </div>
              </div>
              {platform === "android" && (
                <span className="text-[11px] font-bold bg-teal text-white px-2.5 py-0.5 rounded-full">
                  Your device
                </span>
              )}
            </div>
            <ol className="mt-5 space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>Open this website in <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong>.</li>
              <li>
                Tap <strong>Install App</strong> below — or tap the menu icon{" "}
                <MoreVertical className="w-3.5 h-3.5 inline text-slate-600" /> in the top-right corner.
              </li>
              <li>
                Select <strong>&ldquo;Install app&rdquo;</strong> or{" "}
                <strong>&ldquo;Add to Home screen&rdquo;</strong>, then confirm. ASP appears right in your app drawer!
              </li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {canPrompt && (
                <button
                  type="button"
                  onClick={handleOneTapInstall}
                  className="inline-flex items-center gap-1.5 bg-teal text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-teal-dark"
                >
                  <Download className="w-4 h-4" /> One-Tap Install
                </button>
              )}
              {storeUrls.android_apk_url && (
                <a
                  href={storeUrls.android_apk_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-emerald-600 text-emerald-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-emerald-50"
                >
                  <ExternalLink className="w-4 h-4" /> Download Play Store / APK
                </a>
              )}
            </div>
          </article>

          {/* iOS */}
          <article
            id="platform-ios"
            className={`rounded-2xl border p-6 bg-white shadow-sm ${
              platform === "ios" ? "border-teal ring-2 ring-teal/20" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="font-bold text-lg text-navy">iPhone &amp; iPad (iOS / iPadOS)</h3>
                  <p className="text-xs text-slate-500">Safari (iOS 15+ · Push supported on iOS 16.4+)</p>
                </div>
              </div>
              {platform === "ios" && (
                <span className="text-[11px] font-bold bg-teal text-white px-2.5 py-0.5 rounded-full">
                  Your device
                </span>
              )}
            </div>
            <ol className="mt-5 space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>Open this website in <strong>Safari</strong> on your iPhone or iPad.</li>
              <li>
                Tap the <strong>Share</strong> button{" "}
                <Share className="w-3.5 h-3.5 inline text-blue-600" /> at the bottom (or top on iPad).
              </li>
              <li>
                Scroll down, tap{" "}
                <strong>
                  <PlusSquare className="w-3.5 h-3.5 inline mr-0.5" /> Add to Home Screen
                </strong>
                , then tap <strong>Add</strong> in the top-right corner.
              </li>
            </ol>
            <p className="text-xs text-slate-500 mt-4">
              Tip: Apple requires installing web apps through Safari before enabling home-screen push alerts.
            </p>
            {storeUrls.ios_store_url && (
              <div className="mt-4">
                <a
                  href={storeUrls.ios_store_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-navy text-navy px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50"
                >
                  <ExternalLink className="w-4 h-4" /> Open on App Store
                </a>
              </div>
            )}
          </article>

          {/* Windows */}
          <article
            id="platform-windows"
            className={`rounded-2xl border p-6 bg-white shadow-sm ${
              platform === "windows" ? "border-teal ring-2 ring-teal/20" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Monitor className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="font-bold text-lg text-navy">Windows 10 &amp; Windows 11</h3>
                  <p className="text-xs text-slate-500">Microsoft Edge · Google Chrome · Brave</p>
                </div>
              </div>
              {platform === "windows" && (
                <span className="text-[11px] font-bold bg-teal text-white px-2.5 py-0.5 rounded-full">
                  Your device
                </span>
              )}
            </div>
            <ol className="mt-5 space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>
                Click <strong>One-Tap Install</strong> (when shown) or click the{" "}
                <strong>App Install icon</strong> on the right side of the Chrome / Edge address bar.
              </li>
              <li>
                Or open browser menu → <strong>Apps / Save and share</strong> →{" "}
                <strong>Install Academic Support Platform</strong>.
              </li>
              <li>Pin ASP to your Windows Taskbar or Start menu for 1-click launch!</li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {canPrompt && (
                <button
                  type="button"
                  onClick={handleOneTapInstall}
                  className="inline-flex items-center gap-1.5 bg-teal text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-teal-dark"
                >
                  <Download className="w-4 h-4" /> Install Windows App
                </button>
              )}
              <a
                href="/api/download/shortcut?platform=windows"
                className="inline-flex items-center gap-1.5 border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                <Download className="w-4 h-4" /> Desktop Shortcut (.url)
              </a>
              {storeUrls.windows_installer_url && (
                <a
                  href={storeUrls.windows_installer_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-blue-600 text-blue-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-50"
                >
                  <ExternalLink className="w-4 h-4" /> Official Installer
                </a>
              )}
            </div>
          </article>

          {/* macOS */}
          <article
            id="platform-macos"
            className={`rounded-2xl border p-6 bg-white shadow-sm ${
              platform === "macos" ? "border-teal ring-2 ring-teal/20" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-amber/20 text-navy flex items-center justify-center">
                  <Laptop className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="font-bold text-lg text-navy">Mac (macOS)</h3>
                  <p className="text-xs text-slate-500">Safari (macOS Sonoma+) · Chrome · Edge</p>
                </div>
              </div>
              {platform === "macos" && (
                <span className="text-[11px] font-bold bg-teal text-white px-2.5 py-0.5 rounded-full">
                  Your device
                </span>
              )}
            </div>
            <ol className="mt-5 space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>
                In <strong>Safari</strong> (macOS Sonoma or newer): click <strong>File → Add to Dock…</strong>, then click <strong>Add</strong>.
              </li>
              <li>
                In <strong>Chrome / Edge</strong>: click the <strong>Install icon</strong> in the address bar (or menu → <strong>Install Academic Support Platform</strong>).
              </li>
              <li>Launch ASP directly from your macOS Dock or Applications / Launchpad!</li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {canPrompt && (
                <button
                  type="button"
                  onClick={handleOneTapInstall}
                  className="inline-flex items-center gap-1.5 bg-teal text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-teal-dark"
                >
                  <Download className="w-4 h-4" /> Install Mac App
                </button>
              )}
              <a
                href="/api/download/shortcut?platform=macos"
                className="inline-flex items-center gap-1.5 border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                <Download className="w-4 h-4" /> Mac Shortcut (.webloc)
              </a>
              {storeUrls.macos_installer_url && (
                <a
                  href={storeUrls.macos_installer_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-navy text-navy px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50"
                >
                  <ExternalLink className="w-4 h-4" /> Official DMG / Store
                </a>
              )}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
