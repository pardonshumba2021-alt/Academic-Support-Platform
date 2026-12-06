"use client";
import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Download, CheckCircle2, Smartphone } from "lucide-react";

type DetectedPlatform = "android" | "ios" | "windows" | "macos" | "linux" | "unknown";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type InstallContextValue = {
  platform: DetectedPlatform;
  isStandalone: boolean;
  canPrompt: boolean;
  installed: boolean;
  triggerInstall: () => Promise<"accepted" | "dismissed" | "manual">;
};

const InstallContext = createContext<InstallContextValue>({
  platform: "unknown",
  isStandalone: false,
  canPrompt: false,
  installed: false,
  triggerInstall: async () => "manual",
});

function detectPlatform(): DetectedPlatform {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  const plat = (navigator as any).userAgentData?.platform || navigator.platform || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/win/i.test(plat) || /windows/i.test(ua)) return "windows";
  if (/mac/i.test(plat) || /macintosh|mac os x/i.test(ua)) return "macos";
  if (/linux/i.test(plat) || /linux/i.test(ua)) return "linux";
  return "unknown";
}

export function InstallAppProvider({ children }: { children: React.ReactNode }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<DetectedPlatform>("unknown");
  const [isStandalone, setIsStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const syncClientEnv = () => {
      setPlatform(detectPlatform());
      const standalone =
        window.matchMedia?.("(display-mode: standalone)")?.matches ||
        Boolean((window.navigator as any).standalone);
      setIsStandalone(standalone);
      if (standalone) setInstalled(true);
    };
    const initTimer = window.setTimeout(syncClientEnv, 0);

    // Register Service Worker for installability, offline fallback, and Web Push
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Non-fatal in restricted/sandboxed preview frames
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setIsStandalone(true);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<"accepted" | "dismissed" | "manual"> => {
    if (!deferred) return "manual";
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setDeferred(null);
        return "accepted";
      }
      return "dismissed";
    } catch {
      return "manual";
    }
  }, [deferred]);

  return (
    <InstallContext.Provider
      value={{
        platform,
        isStandalone,
        canPrompt: Boolean(deferred),
        installed,
        triggerInstall,
      }}
    >
      {children}
    </InstallContext.Provider>
  );
}

export function useInstallApp() {
  return useContext(InstallContext);
}

export function InstallAppButton({
  variant = "topbar",
  onAfterClick,
  label,
}: {
  variant?: "topbar" | "hero" | "mobile" | "workspace" | "card";
  onAfterClick?: () => void;
  label?: string;
}) {
  const { canPrompt, installed, triggerInstall } = useInstallApp();

  if (installed && variant === "workspace") {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 11,
          color: "var(--mint)",
          padding: "6px 0",
        }}
      >
        <CheckCircle2 size={13} /> ASP App installed
      </span>
    );
  }

  if (canPrompt) {
    const handle = async () => {
      await triggerInstall();
      onAfterClick?.();
    };
    if (variant === "topbar") {
      return (
        <button
          type="button"
          onClick={handle}
          className="border border-white/40 bg-white/10 text-white px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1 hover:bg-teal hover:border-teal transition"
        >
          <Download className="w-3 h-3" />
          {label || "Download App"}
        </button>
      );
    }
    if (variant === "hero") {
      return (
        <button
          type="button"
          onClick={handle}
          className="border border-white/50 bg-white/10 text-white px-5 py-3 rounded-full font-semibold inline-flex items-center gap-2 hover:bg-white hover:text-navy transition"
        >
          <Download size={15} />
          {label || "Install ASP App"}
        </button>
      );
    }
    if (variant === "mobile") {
      return (
        <button
          type="button"
          onClick={handle}
          className="border border-white/40 bg-white/10 text-white px-4 py-2 rounded text-center font-semibold inline-flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4" />
          {label || "Install ASP App"}
        </button>
      );
    }
    if (variant === "workspace") {
      return (
        <button
          type="button"
          onClick={handle}
          className="public-site-link"
          style={{
            background: "none",
            border: "1px solid #35524b",
            borderRadius: 6,
            padding: "7px 10px",
            marginTop: 8,
            width: "100%",
            cursor: "pointer",
            color: "var(--mint)",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Smartphone size={13} /> Install ASP App
          </span>
          <Download size={13} />
        </button>
      );
    }
  }

  // Fallback: route cleanly to /download with OS-specific native install instructions
  if (variant === "topbar") {
    return (
      <Link
        href="/download"
        onClick={onAfterClick}
        className="border border-white/40 bg-white/10 text-white px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1 hover:bg-teal hover:border-teal transition"
      >
        <Download className="w-3 h-3" />
        {label || "Download App"}
      </Link>
    );
  }
  if (variant === "hero") {
    return (
      <Link
        href="/download"
        onClick={onAfterClick}
        className="border border-white/50 bg-white/10 text-white px-5 py-3 rounded-full font-semibold inline-flex items-center gap-2 hover:bg-white hover:text-navy transition"
      >
        <Download size={15} />
        {label || "Download App"}
      </Link>
    );
  }
  if (variant === "mobile") {
    return (
      <Link
        href="/download"
        onClick={onAfterClick}
        className="border border-white/40 bg-white/10 text-white px-4 py-2 rounded text-center font-semibold inline-flex items-center justify-center gap-2"
      >
        <Download className="w-4 h-4" />
        {label || "Download App (Android / iOS / PC / Mac)"}
      </Link>
    );
  }
  if (variant === "workspace") {
    return (
      <Link
        href="/download"
        target="_blank"
        rel="noopener noreferrer"
        className="public-site-link"
        style={{
          border: "1px solid #2e4354",
          borderRadius: 6,
          padding: "7px 10px",
          marginTop: 8,
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Smartphone size={13} /> Download ASP App
        </span>
        <Download size={13} />
      </Link>
    );
  }
  return (
    <Link
      href="/download"
      className="inline-flex items-center gap-2 bg-teal text-white px-5 py-2.5 rounded-full font-semibold hover:bg-teal-dark transition"
    >
      <Download className="w-4 h-4" />
      {label || "Download App"}
    </Link>
  );
}
