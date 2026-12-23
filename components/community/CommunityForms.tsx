"use client";

import { useActionState, useRef, useState } from "react";
import { Paperclip, Send, X } from "lucide-react";
import { communityControl, publishCommunityPost } from "@/lib/community/actions";
import { COMMUNITY_FILES, MAX_COMMUNITY_FILE } from "@/lib/community/data";

export function Composer({ scope, group, parent, staff, audience, reportId }: {
  scope: string; group?: string; parent?: string; staff: boolean; audience: string; reportId?: string;
}) {
  const [state, action, pending] = useActionState(publishCommunityPost, {});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const heading = parent ? "Write a reply" : scope === "feedback" ? "Send private feedback" : "Start a discussion";
  return (
    <form action={action} className="community-compose">
      {(parent || scope !== "all") && <input type="hidden" name="scope" value={scope} />}
      <input type="hidden" name="group" value={group || ""} />
      <input type="hidden" name="parent" value={parent || ""} />
      <input type="hidden" name="surface" value={staff ? "staff" : "student"} />
      <div><h3>{heading}</h3><p className="community-muted">{audience}</p></div>
      {!parent && scope === "all" && <label className="community-field">Topic
        <select name="scope" className="workspace-input" defaultValue="general" disabled={pending}>
          <option value="general">General discussion</option><option value="experiences">Student experiences</option><option value="questions">Questions &amp; peer feedback</option>
        </select>
      </label>}
      {!parent && <label className="community-field">Title<input name="title" required minLength={3} maxLength={140} defaultValue={reportId ? "Report a discussion" : ""} placeholder="Give your post a short title" className="workspace-input" disabled={pending} /></label>}
      <label className="community-field">{parent ? "Reply" : "Message"}<textarea name="body" required maxLength={5000} rows={parent ? 3 : 4}
        defaultValue={reportId ? `Discussion reference: ${reportId}\n\n` : ""}
        placeholder={parent ? "Add to the conversation…" : scope === "feedback" ? "Tell the founders what you’d like them to know…" : "Ask a question or share what you’ve learned…"} className="workspace-input" disabled={pending} /></label>
      <div className="community-compose-toolbar">
        <div className="community-attachments">
          <label className="community-upload"><Paperclip size={16} aria-hidden="true" /> <span>Add image or document</span>
            <input ref={input} aria-label="Add image or document" name="attachment" type="file" accept={Object.keys(COMMUNITY_FILES).map((ext) => `.${ext}`).join(",")} disabled={pending} onChange={(event) => {
              const picked = event.target.files?.[0] || null;
              if (picked && picked.size > MAX_COMMUNITY_FILE) { event.target.value = ""; setFile(null); setFileError("Choose a file up to 3 MB."); }
              else { setFile(picked); setFileError(""); }
            }} />
          </label>
          <small className="community-muted">One file · up to 3 MB</small>
          {file && <button type="button" disabled={pending} className="community-chip" onClick={() => {
            if (input.current) input.current.value = "";
            setFile(null);
          }}>Remove {file.name} <X size={13} /></button>}
        </div>
        <button type="submit" disabled={pending} className="exec-button primary"><Send size={14} /> {pending ? "Sending…" : parent ? "Reply" : scope === "feedback" ? "Send privately" : "Publish post"}</button>
      </div>
      {(fileError || state.error) && <p role="alert" className="community-error">{fileError || state.error}</p>}
    </form>
  );
}

export function Control({ intent, id, enabled, label, primary = false }: { intent: string; id: string; enabled: boolean; label: string; primary?: boolean }) {
  const [state, action, pending] = useActionState(communityControl, {});
  return <form action={action} className="community-control">
    <input type="hidden" name="intent" value={intent} /><input type="hidden" name="id" value={id} /><input type="hidden" name="enabled" value={String(enabled)} />
    <button type="submit" className={`exec-button ${primary ? "primary" : "ghost"}`} disabled={pending} aria-busy={pending}>{pending ? "Saving…" : label}</button>
    {state.error && <small className="community-error" role="alert">{state.error}</small>}
  </form>;
}

export function GroupForm() {
  const [state, action, pending] = useActionState(communityControl, {});
  return <form action={action} className="community-compose">
    <input type="hidden" name="intent" value="create-group" />
    <div><h3>Create a peer support group</h3><p className="community-muted">Any registered student can find and join it. Only members and founders can read its discussions.</p></div>
    <label className="community-field">Group name<input name="name" required minLength={3} maxLength={70} placeholder="e.g. Research Methods Study Circle" className="workspace-input" disabled={pending} /></label>
    <label className="community-field">What is the group for?<textarea name="description" required minLength={8} maxLength={500} rows={3} className="workspace-input" disabled={pending} /></label>
    <button className="exec-button primary" disabled={pending}>{pending ? "Creating…" : "Create group"}</button>
    {state.error && <p className="community-error" role="alert">{state.error}</p>}
  </form>;
}
