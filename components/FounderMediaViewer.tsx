"use client";

import { useEffect, useState } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  PlayCircle,
  ExternalLink,
  Images,
  Link2,
  Linkedin,
  Facebook,
  Instagram,
  Twitter,
  Music2,
  Youtube,
  Github,
  Globe,
} from "lucide-react";
import {
  founderSocialEntries,
  toVideoEmbed,
  type FounderContact,
} from "@/lib/documents/brand";

const SOCIAL_ICONS: Record<string, any> = {
  linkedin: Linkedin,
  facebook: Facebook,
  instagram: Instagram,
  x: Twitter,
  tiktok: Music2,
  youtube: Youtube,
  github: Github,
  website: Globe,
};

export function FounderAvatar({
  founder,
  size = "lg",
}: {
  founder: FounderContact;
  size?: "sm" | "md" | "lg";
}) {
  const initials = founder.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const dim =
    size === "sm"
      ? "w-12 h-12 text-sm"
      : size === "md"
        ? "w-16 h-16 text-lg"
        : "w-24 h-24 text-2xl";

  if (founder.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={founder.photoUrl}
        alt={founder.name}
        className={`${dim} rounded-2xl object-cover border-2 border-teal/25 shadow-sm shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dim} rounded-2xl bg-gradient-to-br from-navy to-teal text-white font-bold flex items-center justify-center shrink-0 shadow-sm border border-amber/40`}
    >
      {initials || "ASP"}
    </div>
  );
}

export function FounderSocialBadges({ founder }: { founder: FounderContact }) {
  const socials = founderSocialEntries(founder);
  if (!socials.length) return null;
  return (
    <>
      {socials.map((s) => {
        const Icon = SOCIAL_ICONS[s.id] || Globe;
        return (
          <a
            key={s.id}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-navy border border-slate-200 px-3 py-1.5 rounded-full hover:border-teal hover:text-teal bg-white transition"
          >
            <Icon className="w-3.5 h-3.5" />
            {s.label}
          </a>
        );
      })}
    </>
  );
}

export function FounderEssentialLinks({ founder }: { founder: FounderContact }) {
  if (!founder.links?.length) return null;
  return (
    <div className="pt-4 border-t border-slate-100">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
        <Link2 className="w-3.5 h-3.5 text-teal" />
        Essential links &amp; resources
      </p>
      <div className="flex flex-wrap gap-2">
        {founder.links.map((item, i) => (
          <a
            key={`${item.url}-${i}`}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal bg-teal/5 border border-teal/25 hover:bg-teal hover:text-white px-3 py-1.5 rounded-lg transition"
          >
            <span>{item.label}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        ))}
      </div>
    </div>
  );
}

export default function FounderMediaViewer({ founder }: { founder: FounderContact }) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const gallery = founder.gallery || [];
  const videos = founder.videos || [];

  useEffect(() => {
    if (lightboxIdx === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowRight") {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % gallery.length));
      }
      if (e.key === "ArrowLeft") {
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + gallery.length) % gallery.length,
        );
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lightboxIdx, gallery.length]);

  if (!gallery.length && !videos.length) return null;

  return (
    <div className="space-y-5 pt-4 border-t border-slate-100">
      {videos.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
            <PlayCircle className="w-3.5 h-3.5 text-teal" />
            {videos.length === 1 ? "Video" : `Videos (${videos.length})`}
          </p>
          <div className="space-y-3">
            {videos.map((vid, idx) => {
              const embed = toVideoEmbed(vid.url);
              return (
                <figure
                  key={`${vid.url}-${idx}`}
                  className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950"
                >
                  {embed.kind === "native" ? (
                    <video
                      src={embed.src}
                      controls
                      preload="metadata"
                      playsInline
                      className="w-full max-h-[300px] bg-black"
                    />
                  ) : embed.kind === "iframe" ? (
                    <div className="relative w-full aspect-video">
                      <iframe
                        src={embed.src}
                        title={vid.title || `${founder.name} video ${idx + 1}`}
                        className="absolute inset-0 w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <a
                      href={embed.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-4 bg-slate-50 text-navy hover:text-teal text-sm font-semibold"
                    >
                      <span className="inline-flex items-center gap-2">
                        <PlayCircle className="w-5 h-5 text-teal" />
                        {vid.title || "Watch video"}
                      </span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {vid.title && embed.kind !== "link" && (
                    <figcaption className="px-3 py-2 text-xs text-slate-700 bg-slate-50 border-t border-slate-200">
                      {vid.title}
                    </figcaption>
                  )}
                </figure>
              );
            })}
          </div>
        </div>
      )}

      {gallery.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
            <Images className="w-3.5 h-3.5 text-teal" />
            Photo gallery ({gallery.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {gallery.map((img, idx) => (
              <button
                key={`${img.url}-${idx}`}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-square text-left focus:outline-none focus:ring-2 focus:ring-teal"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.caption || `${founder.name} photo ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                  loading="lazy"
                />
                {img.caption && (
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent text-white text-[10px] px-2 py-1.5 line-clamp-2">
                    {img.caption}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {lightboxIdx !== null && gallery[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90dvh] flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Close image viewer"
              className="absolute -top-10 right-0 text-white/90 hover:text-white p-1.5 rounded-full bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={gallery[lightboxIdx].url}
              alt={gallery[lightboxIdx].caption || `${founder.name} photo`}
              className="max-h-[75dvh] max-w-full rounded-xl object-contain shadow-2xl"
            />
            {gallery[lightboxIdx].caption && (
              <p className="text-sm text-white/90 text-center max-w-xl">
                {gallery[lightboxIdx].caption}
              </p>
            )}
            {gallery.length > 1 && (
              <div className="flex items-center gap-4 text-white text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx - 1 + gallery.length) % gallery.length)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span>
                  {lightboxIdx + 1} / {gallery.length}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % gallery.length)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
