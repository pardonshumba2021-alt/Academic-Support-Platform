/* Authenticated photos are streamed from same-origin routes; the image optimizer cannot forward the session. */
/* eslint-disable @next/next/no-img-element */
"use client";

import { useActionState, useRef, useState } from "react";
import { Camera, Ban, ThumbsDown, ThumbsUp, UserCheck, X } from "lucide-react";
import { communitySocialAction, publishCommunityStory, saveCommunityProfile } from "@/lib/community/actions";
import { MAX_COMMUNITY_FILE, MAX_VIDEO_SECONDS, VIDEO_TYPES } from "@/lib/community/data";
import { checkVideo } from "@/lib/community/videoCheck";

const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp";
const STORY_ACCEPT = ".jpg,.jpeg,.png,.webp,.mp4,.webm";

export function SocialControl({ intent, id, enabled, label, primary = false, tone = "ghost" }: {
  intent: string; id?: string; enabled: boolean; label: string; primary?: boolean; tone?: "ghost" | "danger";
}) {
  const [state, action, pending] = useActionState(communitySocialAction, {});
  return <form action={action} className="community-control">
    <input type="hidden" name="intent" value={intent} />{id && <input type="hidden" name="id" value={id} />}<input type="hidden" name="enabled" value={String(enabled)} />
    <button type="submit" className={`exec-button ${primary ? "primary" : tone === "danger" ? "danger" : "ghost"}`} disabled={pending} aria-busy={pending}>
      {pending ? "Saving…" : label}
    </button>
    {state.error && <small className="community-error" role="alert">{state.error}</small>}
  </form>;
}

export function FollowButton({ id, following }: { id: string; following: boolean }) {
  return <SocialControl intent="follow-student" id={id} enabled={!following} label={following ? "Following · Unfollow" : "Follow"} primary={!following}
    tone="ghost" />;
}

export function ReactionButtons({ id, mine, likes }: { id: string; mine: number | null; likes: number }) {
  const [state, action, pending] = useActionState(communitySocialAction, {});
  const liked = mine === 1, disliked = mine === -1;
  const react = (value: number) => (
    <form action={action} className="community-reaction-form">
      <input type="hidden" name="intent" value="react" /><input type="hidden" name="id" value={id} />
      <input type="hidden" name="value" value={String(value)} />
      <button type="submit" className={`community-reaction${value === 1 ? (liked ? " on" : "") : (disliked ? " on down" : "")}`} disabled={pending} aria-pressed={value === 1 ? liked : disliked}
        aria-label={value === 1 ? (liked ? "Remove like" : "Like") : (disliked ? "Remove dislike" : "Dislike")}>
        {value === 1 ? <ThumbsUp size={15} /> : <ThumbsDown size={15} />}
        {value === 1 && <span>{likes} {likes === 1 ? "like" : "likes"}</span>}
      </button>
    </form>
  );
  return <div className="community-reactions">
    {react(liked ? 0 : 1)}
    {react(disliked ? 0 : -1)}
    {state.error && <small className="community-error" role="alert">{state.error}</small>}
  </div>;
}

export function ProfileForm({ bio, studyArea, interests, hasPhoto, photoUrl }: {
  bio: string; studyArea: string; interests: string[]; hasPhoto: boolean; photoUrl: string | null;
}) {
  const [state, action, pending] = useActionState(saveCommunityProfile, {});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return <form action={action} className="community-compose community-profile-form">
    <div className="community-profile-top">
      <div className="community-avatar large" aria-hidden="true">{photoUrl && hasPhoto ? <img src={photoUrl} alt="" /> : <Camera size={22} />}</div>
      <div><h3>Your profile</h3><p className="community-muted">Students can find you through suggestions and follow you. Your photo, bio and study area are visible only to registered students and founders.</p></div>
    </div>
    <label className="community-field">Study area<input name="study_area" maxLength={80} defaultValue={studyArea} placeholder="e.g. Accounting" className="workspace-input" disabled={pending} /></label>
    <label className="community-field">Bio <small className="community-muted">(160 characters)</small><textarea name="bio" maxLength={160} rows={2} defaultValue={bio} className="workspace-input" disabled={pending} /></label>
    <label className="community-field">Interests <small className="community-muted">(up to 5, separated by commas)</small><input name="interests" defaultValue={interests.join(", ")} placeholder="Excel, Research, Presentations" className="workspace-input" disabled={pending} /></label>
    <div className="community-compose-toolbar">
      <div className="community-attachments">
        <label className="community-upload"><Camera size={16} aria-hidden="true" /> <span>{hasPhoto ? "Change photo" : "Upload photo"}</span>
          <input ref={input} aria-label="Profile photo" name="photo" type="file" accept={PHOTO_ACCEPT} disabled={pending} onChange={(event) => {
            const picked = event.target.files?.[0] || null;
            if (picked && picked.size > MAX_COMMUNITY_FILE) { event.target.value = ""; setFile(null); setFileError("Choose an image up to 3 MB."); }
            else { setFile(picked); setFileError(""); }
          }} />
        </label>
        <small className="community-muted">JPG, PNG or WebP · up to 3 MB</small>
        {file && <button type="button" className="community-chip" disabled={pending} onClick={() => { if (input.current) input.current.value = ""; setFile(null); }}>Remove {file.name} <X size={13} /></button>}
      </div>
      <button type="submit" className="exec-button primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
    </div>
    {(fileError || state.error) && <p role="alert" className="community-error">{fileError || state.error}</p>}
    {state.ok && <p role="status" className="community-ok">{state.ok}</p>}
  </form>;
}

export function StoryForm() {
  const [state, action, pending] = useActionState(publishCommunityStory, {});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return <form action={action} className="community-compose community-story-form" key={state.ok || "compose"}>
    <div><h3>Share a story</h3><p className="community-muted">Text, one photo or one short video. Stories disappear after 24 hours and are seen by students who follow you.</p></div>
    <label className="community-field">Story<textarea name="body" maxLength={280} rows={2} placeholder="What did you learn, finish or celebrate today?" className="workspace-input" disabled={pending} /></label>
    <div className="community-compose-toolbar">
      <div className="community-attachments">
        <label className="community-upload"><Camera size={16} aria-hidden="true" /> <span>Add photo or video</span>
          <input ref={input} aria-label="Story photo or video" name="image" type="file" accept={STORY_ACCEPT} disabled={pending} onChange={async (event) => {
            const picked = event.target.files?.[0] || null;
            if (!picked) { setFile(null); setFileError(""); return; }
            const isVideo = VIDEO_TYPES.includes(picked.type) || /\.(mp4|webm)$/i.test(picked.name);
            const error = isVideo ? await checkVideo(picked) : picked.size > MAX_COMMUNITY_FILE ? "Choose an image up to 3 MB." : null;
            if (error) { event.target.value = ""; setFile(null); setFileError(error); }
            else { setFile(picked); setFileError(""); }
          }} />
        </label>
        {file && <button type="button" className="community-chip" disabled={pending} onClick={() => { if (input.current) input.current.value = ""; setFile(null); }}>Remove {file.name} <X size={13} /></button>}
        <small className="community-muted">Videos up to 25 MB and {MAX_VIDEO_SECONDS} seconds</small>
      </div>
      <button type="submit" className="exec-button primary" disabled={pending}>{pending ? "Sharing…" : "Share story"}</button>
    </div>
    {(fileError || state.error) && <p role="alert" className="community-error">{fileError || state.error}</p>}
    {state.ok && <p role="status" className="community-ok">{state.ok}</p>}
  </form>;
}

export function DeleteStoryButton({ id }: { id: string }) {
  return <SocialControl intent="delete-story" id={id} enabled label={"Delete story"} tone="danger" />;
}

export function SuggestionActions({ id, following }: { id: string; following: boolean }) {
  return <div className="community-suggestion-actions">
    <FollowButton id={id} following={following} />
    <SocialControl intent="dismiss" id={id} enabled label="Not interested" />
  </div>;
}

export function BlockButton({ id, blocked }: { id: string; blocked: boolean }) {
  const Icon = blocked ? UserCheck : Ban;
  return <div className="community-block"><Icon size={14} aria-hidden="true" />
    <SocialControl intent="block" id={id} enabled={!blocked} label={blocked ? "Unblock" : "Block student"} tone="danger" /></div>;
}

export function MarkReadButton() {
  return <SocialControl intent="mark-read" enabled label="Mark all as read" />;
}
