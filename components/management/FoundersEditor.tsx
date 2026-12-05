"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Upload,
  Trash2,
  Plus,
  ExternalLink,
  Image as ImageIcon,
  Video,
  Link2,
  Globe,
  CheckCircle2,
  Loader2,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { saveSetting } from "@/lib/management/actions";
import { parseArrayField, toVideoEmbed } from "@/lib/documents/brand";

type FounderKey = "pardon" | "tatenda";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (matches Supabase public-assets bucket)

const SOCIAL_FIELDS = [
  { suffix: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/... or handle" },
  { suffix: "facebook", label: "Facebook", placeholder: "https://facebook.com/... or handle" },
  { suffix: "instagram", label: "Instagram", placeholder: "@handle or https://instagram.com/..." },
  { suffix: "x", label: "X / Twitter", placeholder: "@handle or https://x.com/..." },
  { suffix: "tiktok", label: "TikTok", placeholder: "@handle or https://tiktok.com/@..." },
  { suffix: "youtube", label: "YouTube", placeholder: "@channel or https://youtube.com/..." },
  { suffix: "github", label: "GitHub", placeholder: "username or https://github.com/..." },
  { suffix: "website", label: "Website / Portfolio", placeholder: "https://your-site.com" },
];

function sanitizeExt(filename: string, fallback: string): string {
  const m = filename.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : fallback;
}

export default function FoundersEditor({ row }: { row: any }) {
  const initialRaw = (row?.value && typeof row.value === "object" ? row.value : {}) as Record<
    string,
    any
  >;

  const [values, setValues] = useState<Record<string, any>>(() => ({
    ...initialRaw,
    pardon_gallery: parseArrayField(initialRaw.pardon_gallery),
    pardon_videos: parseArrayField(initialRaw.pardon_videos),
    pardon_links: parseArrayField(initialRaw.pardon_links),
    tatenda_gallery: parseArrayField(initialRaw.tatenda_gallery),
    tatenda_videos: parseArrayField(initialRaw.tatenda_videos),
    tatenda_links: parseArrayField(initialRaw.tatenda_links),
  }));
  const [revision, setRevision] = useState<number>(row?.workspace_revision ?? 0);
  const [active, setActive] = useState<FounderKey>("pardon");
  const [uploading, setUploading] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [pending, start] = useTransition();

  // Temp inputs for external URLs
  const [galleryUrlInput, setGalleryUrlInput] = useState("");
  const [galleryCaptionInput, setGalleryCaptionInput] = useState("");
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [videoTitleInput, setVideoTitleInput] = useState("");
  const [linkLabelInput, setLinkLabelInput] = useState("");
  const [linkUrlInput, setLinkUrlInput] = useState("");

  const k = active;
  const gallery: { url: string; caption?: string }[] = Array.isArray(values[`${k}_gallery`])
    ? values[`${k}_gallery`]
    : [];
  const videos: { url: string; title?: string }[] = Array.isArray(values[`${k}_videos`])
    ? values[`${k}_videos`]
    : [];
  const links: { label: string; url: string }[] = Array.isArray(values[`${k}_links`])
    ? values[`${k}_links`]
    : [];

  function setField(fieldKey: string, val: any) {
    setValues((prev) => ({ ...prev, [fieldKey]: val }));
    setStatus("");
    setError("");
  }

  async function uploadToPublicAssets(
    file: File,
    folder: string,
    kind: "image" | "video",
  ): Promise<string> {
    const allowedImages = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    const allowedVideos = ["video/mp4", "video/webm", "video/quicktime"];
    const allowed = kind === "image" ? allowedImages : allowedVideos;
    if (!allowed.includes(file.type)) {
      throw new Error(
        kind === "image"
          ? "Unsupported image format. Please use JPG, PNG, WebP, or GIF."
          : "Unsupported video format. Please use MP4, WebM, or MOV.",
      );
    }
    const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (file.size > maxBytes) {
      throw new Error(
        kind === "image"
          ? "Image is too large (max 10 MB per image)."
          : "Video is too large (max 50 MB per video — for larger videos, paste a YouTube or Vimeo link).",
      );
    }

    const supabase = createClient();
    const ext = sanitizeExt(file.name, kind === "image" ? "jpg" : "mp4");
    const rand = Math.random().toString(36).slice(2, 8);
    const objectPath = `founders/${folder}/${Date.now()}-${rand}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("public-assets")
      .upload(objectPath, file, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (upErr) {
      throw new Error(
        upErr.message ||
          "Upload failed. Make sure you are signed in as an owner/admin and storage policies are active.",
      );
    }

    const { data } = supabase.storage.from("public-assets").getPublicUrl(objectPath);
    if (!data?.publicUrl) {
      throw new Error("Upload finished, but public URL could not be retrieved.");
    }
    return data.publicUrl;
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setStatus("");
    setUploading("photo");
    try {
      const url = await uploadToPublicAssets(file, `${k}/profile`, "image");
      setField(`${k}_photo_url`, url);
      setStatus("Profile photo uploaded! Remember to click Save changes below to publish it.");
    } catch (err: any) {
      setError(err?.message || "Photo upload failed.");
    } finally {
      setUploading("");
    }
  }

  async function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setError("");
    setStatus("");
    setUploading("gallery");
    try {
      const uploaded: { url: string; caption: string }[] = [];
      for (const file of files.slice(0, 10)) {
        const url = await uploadToPublicAssets(file, `${k}/gallery`, "image");
        uploaded.push({ url, caption: "" });
      }
      setField(`${k}_gallery`, [...gallery, ...uploaded]);
      setStatus(
        `${uploaded.length} gallery image${uploaded.length > 1 ? "s" : ""} uploaded! Click Save changes below to publish.`,
      );
    } catch (err: any) {
      setError(err?.message || "Gallery upload failed.");
    } finally {
      setUploading("");
    }
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setStatus("");
    setUploading("video");
    try {
      const url = await uploadToPublicAssets(file, `${k}/videos`, "video");
      const defaultTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      setField(`${k}_videos`, [...videos, { url, title: defaultTitle }]);
      setStatus("Video uploaded! Click Save changes below to publish it on /founders.");
    } catch (err: any) {
      setError(err?.message || "Video upload failed.");
    } finally {
      setUploading("");
    }
  }

  function addGalleryUrl() {
    const u = galleryUrlInput.trim();
    if (!/^https?:\/\//i.test(u)) {
      setError("Enter a valid https:// image URL.");
      return;
    }
    setField(`${k}_gallery`, [...gallery, { url: u, caption: galleryCaptionInput.trim() }]);
    setGalleryUrlInput("");
    setGalleryCaptionInput("");
  }

  function addVideoUrl() {
    const u = videoUrlInput.trim();
    if (!/^https?:\/\//i.test(u)) {
      setError("Enter a valid https:// video URL (YouTube, Vimeo, or direct .mp4/.webm).");
      return;
    }
    setField(`${k}_videos`, [...videos, { url: u, title: videoTitleInput.trim() }]);
    setVideoUrlInput("");
    setVideoTitleInput("");
  }

  function addCustomLink() {
    const label = linkLabelInput.trim();
    let url = linkUrlInput.trim();
    if (!label || !url) {
      setError("Enter both a link label and a URL.");
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    setField(`${k}_links`, [...links, { label, url }]);
    setLinkLabelInput("");
    setLinkUrlInput("");
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    start(async () => {
      const payload: Record<string, any> = {};
      for (const fk of ["pardon", "tatenda"] as const) {
        payload[`${fk}_name`] = String(values[`${fk}_name`] || "").trim();
        payload[`${fk}_role`] = String(values[`${fk}_role`] || "").trim();
        payload[`${fk}_bio`] = String(values[`${fk}_bio`] || "").trim();
        payload[`${fk}_email`] = String(values[`${fk}_email`] || "").trim();
        payload[`${fk}_phone`] = String(values[`${fk}_phone`] || "").trim();
        payload[`${fk}_whatsapp`] = String(values[`${fk}_whatsapp`] || "").replace(/\D/g, "");
        payload[`${fk}_photo_url`] = String(values[`${fk}_photo_url`] || "").trim();
        payload[`${fk}_video_url`] = String(values[`${fk}_video_url`] || "").trim();
        payload[`${fk}_gallery`] = Array.isArray(values[`${fk}_gallery`])
          ? values[`${fk}_gallery`].filter((x: any) => x?.url)
          : [];
        payload[`${fk}_videos`] = Array.isArray(values[`${fk}_videos`])
          ? values[`${fk}_videos`].filter((x: any) => x?.url)
          : [];
        payload[`${fk}_links`] = Array.isArray(values[`${fk}_links`])
          ? values[`${fk}_links`].filter((x: any) => x?.label && x?.url)
          : [];
        for (const s of SOCIAL_FIELDS) {
          payload[`${fk}_${s.suffix}`] = String(values[`${fk}_${s.suffix}`] || "").trim();
        }
      }

      const res = await saveSetting("founders", payload, revision);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setValues({
        ...res.record.value,
        pardon_gallery: parseArrayField(res.record.value?.pardon_gallery),
        pardon_videos: parseArrayField(res.record.value?.pardon_videos),
        pardon_links: parseArrayField(res.record.value?.pardon_links),
        tatenda_gallery: parseArrayField(res.record.value?.tatenda_gallery),
        tatenda_videos: parseArrayField(res.record.value?.tatenda_videos),
        tatenda_links: parseArrayField(res.record.value?.tatenda_links),
      });
      setRevision(res.record.workspace_revision);
      setStatus(
        `Saved revision ${res.record.workspace_revision}. Changes are now live on /founders, /contact, /, and the footer.`,
      );
    });
  }

  return (
    <form className="panel panel-body" onSubmit={handleSave} style={{ display: "grid", gap: 22 }}>
      {/* Top tab selector + preview link */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          paddingBottom: 14,
          borderBottom: "1px solid var(--stroke)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {(["pardon", "tatenda"] as const).map((fk) => {
            const isCurrent = active === fk;
            const title =
              String(values[`${fk}_name`] || "").trim() ||
              (fk === "pardon" ? "Pardon Shumba" : "Tatenda Makuvaza");
            return (
              <button
                key={fk}
                type="button"
                onClick={() => setActive(fk)}
                className={isCurrent ? "exec-button primary" : "exec-button ghost"}
              >
                {title}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="quiet-note">Rev {revision}</span>
          <Link
            href="/founders"
            target="_blank"
            rel="noopener noreferrer"
            className="exec-button ghost"
            style={{ fontSize: 12 }}
          >
            Preview /founders <ExternalLink size={13} />
          </Link>
        </div>
      </div>

      {error && (
        <p className="error-note" role="alert">
          {error}
        </p>
      )}
      {status && (
        <p
          role="status"
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: "rgba(30,127,125,0.12)",
            border: "1px solid rgba(30,127,125,0.4)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 13,
          }}
        >
          <CheckCircle2 size={15} />
          {status}
        </p>
      )}

      {/* 1. Identity & Contacts */}
      <section style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>1. Biography &amp; direct contacts</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
          }}
        >
          <label className="management-field">
            <span>Full name *</span>
            <input
              type="text"
              required
              value={values[`${k}_name`] || ""}
              onChange={(e) => setField(`${k}_name`, e.target.value)}
            />
          </label>
          <label className="management-field">
            <span>Role / speciality</span>
            <input
              type="text"
              value={values[`${k}_role`] || ""}
              onChange={(e) => setField(`${k}_role`, e.target.value)}
            />
          </label>
          <label className="management-field">
            <span>Public email</span>
            <input
              type="email"
              value={values[`${k}_email`] || ""}
              onChange={(e) => setField(`${k}_email`, e.target.value)}
            />
          </label>
          <label className="management-field">
            <span>Phone number</span>
            <input
              type="text"
              placeholder="+263 7XX XXX XXX"
              value={values[`${k}_phone`] || ""}
              onChange={(e) => setField(`${k}_phone`, e.target.value)}
            />
          </label>
          <label className="management-field">
            <span>WhatsApp digits (country code, no +)</span>
            <input
              type="text"
              placeholder="263787700388"
              value={values[`${k}_whatsapp`] || ""}
              onChange={(e) => setField(`${k}_whatsapp`, e.target.value)}
            />
          </label>
        </div>
        <label className="management-field">
          <span>Biography</span>
          <textarea
            rows={5}
            placeholder="Write academic background, qualifications, research strengths, experience, and teaching approach..."
            value={values[`${k}_bio`] || ""}
            onChange={(e) => setField(`${k}_bio`, e.target.value)}
          />
        </label>
      </section>

      {/* 2. Profile Photo */}
      <section
        style={{
          display: "grid",
          gap: 12,
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
        }}
      >
        <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
          <ImageIcon size={16} /> 2. Profile portrait photo
        </h3>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          {values[`${k}_photo_url`] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={values[`${k}_photo_url`]}
              alt="Founder portrait preview"
              style={{
                width: 88,
                height: 88,
                borderRadius: 14,
                objectFit: "cover",
                border: "1px solid var(--stroke)",
              }}
            />
          ) : (
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: 14,
                border: "1px dashed var(--stroke)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                opacity: 0.7,
              }}
            >
              No photo
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 240 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <label className="exec-button primary" style={{ cursor: "pointer", fontSize: 12 }}>
                {uploading === "photo" ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Uploading…
                  </>
                ) : (
                  <>
                    <Upload size={14} /> Upload photo (JPG/PNG/WebP, max 10 MB)
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoUpload}
                  disabled={Boolean(uploading)}
                  style={{ display: "none" }}
                />
              </label>
              {values[`${k}_photo_url`] && (
                <button
                  type="button"
                  onClick={() => setField(`${k}_photo_url`, "")}
                  className="exec-button ghost"
                  style={{ fontSize: 12 }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              )}
            </div>
            <input
              type="url"
              placeholder="Or paste an https:// image URL"
              value={values[`${k}_photo_url`] || ""}
              onChange={(e) => setField(`${k}_photo_url`, e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* 3. Photo Gallery */}
      <section
        style={{
          display: "grid",
          gap: 12,
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
            <ImageIcon size={16} /> 3. Photo gallery ({gallery.length})
          </h3>
          <label className="exec-button ghost" style={{ cursor: "pointer", fontSize: 12 }}>
            {uploading === "gallery" ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Uploading…
              </>
            ) : (
              <>
                <Upload size={14} /> Upload gallery images
              </>
            )}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleGalleryUpload}
              disabled={Boolean(uploading)}
              style={{ display: "none" }}
            />
          </label>
        </div>

        {gallery.length > 0 && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
              gap: 12,
            }}
          >
            {gallery.map((img, idx) => (
              <div
                key={`${img.url}-${idx}`}
                style={{
                  border: "1px solid var(--stroke)",
                  borderRadius: 12,
                  padding: 8,
                  display: "grid",
                  gap: 8,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.caption || `Gallery image ${idx + 1}`}
                  style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8 }}
                />
                <input
                  type="text"
                  placeholder="Optional caption"
                  value={img.caption || ""}
                  onChange={(e) => {
                    const next = [...gallery];
                    next[idx] = { ...next[idx], caption: e.target.value };
                    setField(`${k}_gallery`, next);
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setField(
                      `${k}_gallery`,
                      gallery.filter((_, i) => i !== idx),
                    )
                  }
                  className="exec-button ghost"
                  style={{ fontSize: 11, justifyContent: "center" }}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            type="url"
            placeholder="Or add image by https:// URL"
            value={galleryUrlInput}
            onChange={(e) => setGalleryUrlInput(e.target.value)}
            style={{ flex: 2, minWidth: 200 }}
          />
          <input
            type="text"
            placeholder="Caption (optional)"
            value={galleryCaptionInput}
            onChange={(e) => setGalleryCaptionInput(e.target.value)}
            style={{ flex: 1, minWidth: 140 }}
          />
          <button type="button" onClick={addGalleryUrl} className="exec-button ghost">
            <Plus size={14} /> Add image URL
          </button>
        </div>
      </section>

      {/* 4. Videos (Upload up to 50 MB or embed YouTube/Vimeo) */}
      <section
        style={{
          display: "grid",
          gap: 12,
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
            <Video size={16} /> 4. Videos ({videos.length})
          </h3>
          <label className="exec-button ghost" style={{ cursor: "pointer", fontSize: 12 }}>
            {uploading === "video" ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Uploading video…
              </>
            ) : (
              <>
                <Upload size={14} /> Upload video (MP4/WebM/MOV, max 50 MB)
              </>
            )}
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={handleVideoUpload}
              disabled={Boolean(uploading)}
              style={{ display: "none" }}
            />
          </label>
        </div>
        <p className="quiet-note" style={{ margin: 0 }}>
          Upload short intro clips directly (up to 50 MB) or paste any YouTube, YouTube Shorts, or
          Vimeo link below for embedded playback.
        </p>

        {videos.length > 0 && (
          <div style={{ display: "grid", gap: 12 }}>
            {videos.map((vid, idx) => {
              const emb = toVideoEmbed(vid.url);
              return (
                <div
                  key={`${vid.url}-${idx}`}
                  style={{
                    border: "1px solid var(--stroke)",
                    borderRadius: 12,
                    padding: 10,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <input
                      type="text"
                      placeholder="Video title / caption"
                      value={vid.title || ""}
                      onChange={(e) => {
                        const next = [...videos];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setField(`${k}_videos`, next);
                      }}
                      style={{ flex: 1, minWidth: 180 }}
                    />
                    <a
                      href={vid.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="exec-button ghost"
                      style={{ fontSize: 11 }}
                    >
                      Open <ExternalLink size={12} />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setField(
                          `${k}_videos`,
                          videos.filter((_, i) => i !== idx),
                        )
                      }
                      className="exec-button ghost"
                      style={{ fontSize: 11 }}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                  {emb.kind === "native" && (
                    <video
                      src={emb.src}
                      controls
                      preload="metadata"
                      style={{ width: "100%", maxHeight: 220, borderRadius: 8, background: "#000" }}
                    />
                  )}
                  <small className="quiet-note" style={{ wordBreak: "break-all" }}>
                    {vid.url}
                  </small>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            type="url"
            placeholder="Paste YouTube, Vimeo, or direct .mp4 URL"
            value={videoUrlInput}
            onChange={(e) => setVideoUrlInput(e.target.value)}
            style={{ flex: 2, minWidth: 220 }}
          />
          <input
            type="text"
            placeholder="Video title (optional)"
            value={videoTitleInput}
            onChange={(e) => setVideoTitleInput(e.target.value)}
            style={{ flex: 1, minWidth: 150 }}
          />
          <button type="button" onClick={addVideoUrl} className="exec-button ghost">
            <Plus size={14} /> Add video link
          </button>
        </div>
      </section>

      {/* 5. Social Media Handles */}
      <section
        style={{
          display: "grid",
          gap: 12,
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
        }}
      >
        <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
          <Globe size={16} /> 5. Social media handles &amp; profiles
        </h3>
        <p className="quiet-note" style={{ margin: 0 }}>
          Paste either a full profile URL or just an @handle — links automatically normalize on the
          public website.
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 12,
          }}
        >
          {SOCIAL_FIELDS.map((s) => (
            <label key={s.suffix} className="management-field">
              <span>{s.label}</span>
              <input
                type="text"
                placeholder={s.placeholder}
                value={values[`${k}_${s.suffix}`] || ""}
                onChange={(e) => setField(`${k}_${s.suffix}`, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      {/* 6. Custom Essential Links */}
      <section
        style={{
          display: "grid",
          gap: 12,
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
        }}
      >
        <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
          <Link2 size={16} /> 6. Essential links ({links.length})
        </h3>
        <p className="quiet-note" style={{ margin: 0 }}>
          Add Google Scholar, ResearchGate, ORCID, CV / Resume, published papers, Calendly booking
          pages, or any other useful link.
        </p>

        {links.length > 0 && (
          <div style={{ display: "grid", gap: 8 }}>
            {links.map((item, idx) => (
              <div
                key={`${item.url}-${idx}`}
                style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}
              >
                <input
                  type="text"
                  placeholder="Label"
                  value={item.label}
                  onChange={(e) => {
                    const next = [...links];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setField(`${k}_links`, next);
                  }}
                  style={{ flex: 1, minWidth: 160 }}
                />
                <input
                  type="url"
                  placeholder="https://..."
                  value={item.url}
                  onChange={(e) => {
                    const next = [...links];
                    next[idx] = { ...next[idx], url: e.target.value };
                    setField(`${k}_links`, next);
                  }}
                  style={{ flex: 2, minWidth: 220 }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setField(
                      `${k}_links`,
                      links.filter((_, i) => i !== idx),
                    )
                  }
                  className="exec-button ghost"
                  style={{ fontSize: 11 }}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            type="text"
            placeholder="Label (e.g. Google Scholar, CV, ResearchGate)"
            value={linkLabelInput}
            onChange={(e) => setLinkLabelInput(e.target.value)}
            style={{ flex: 1, minWidth: 180 }}
          />
          <input
            type="text"
            placeholder="URL (https://...)"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            style={{ flex: 2, minWidth: 220 }}
          />
          <button type="button" onClick={addCustomLink} className="exec-button ghost">
            <Plus size={14} /> Add link
          </button>
        </div>
      </section>

      {/* Footer save bar */}
      <div
        className="management-actions"
        style={{
          paddingTop: 14,
          borderTop: "1px solid var(--stroke)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <p className="quiet-note" style={{ margin: 0 }}>
          Saves both founders&apos; biographies, uploaded media references, social handles, and
          links as one audited revision.
        </p>
        <button
          className="exec-button primary"
          type="submit"
          disabled={pending || Boolean(uploading)}
        >
          {pending ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Saving…
            </>
          ) : (
            <>
              <Save size={14} /> Save changes
            </>
          )}
        </button>
      </div>
    </form>
  );
}
