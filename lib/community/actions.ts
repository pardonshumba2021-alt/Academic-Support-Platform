"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_FILES, COMMUNITY_ID, PHOTO_TYPES, TOPICS, VIDEO_TYPES, sizeLimitFor } from "./data";

type Status = { error?: string; ok?: string };
const text = (form: FormData, name: string) => String(form.get(name) || "").trim();
const uuid = (value: string) => COMMUNITY_ID.test(value) ? value : null;
const activePaths = () => { revalidatePath("/dashboard/messages"); revalidatePath("/admin/community"); };

async function getContext() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  return { db, user: user?.email_confirmed_at ? user : null };
}

function validSignature(bytes: Uint8Array, ext: string) {
  const prefix = (pattern: number[]) => pattern.every((n, i) => bytes[i] === n);
  if (ext === "jpg" || ext === "jpeg") return prefix([255, 216, 255]);
  if (ext === "png") return prefix([137,80,78,71,13,10,26,10]);
  if (ext === "webp") return prefix([82,73,70,70]) && bytes.slice(8,12).join(",") === "87,69,66,80";
  if (ext === "pdf") return prefix([37,80,68,70,45]);
  if (ext === "mp4") return bytes.slice(4,8).join(",") === "102,116,121,112";
  if (ext === "webm") return prefix([26,69,223,163]);
  return prefix([80,75,3,4]);
}

export async function publishCommunityPost(_: Status, form: FormData): Promise<Status> {
  const scope = text(form,"scope"), group = text(form,"group"), parent = text(form,"parent");
  const title = text(form,"title"), body = text(form,"body");
  if ((parent && !uuid(parent)) || (group && !uuid(group)) || (!parent && (!Object.hasOwn(TOPICS,scope) || title.length < 3 || title.length > 140))) return { error: "Select a valid topic and enter a title of 3–140 characters." };
  if (!body || body.length > 5000) return { error: "Enter a message of 1–5,000 characters." };
  const { db, user } = await getContext();
  if (!user) return { error: "Sign in with a verified account to post." };
  const file = form.get("attachment");
  let key: string | null = null;
  let name: string | null = null;
  if (file instanceof File && file.size) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const mime = Object.hasOwn(COMMUNITY_FILES,ext) ? COMMUNITY_FILES[ext as keyof typeof COMMUNITY_FILES] : null;
    if (!mime || file.size > sizeLimitFor(mime)) return { error: "Choose a JPG, PNG, WebP, PDF, DOCX or XLSX file up to 3 MB, or an MP4 or WebM video up to 25 MB." };
    if (!validSignature(new Uint8Array(await file.slice(0,12).arrayBuffer()),ext)) return { error: "The attachment does not match the selected file format." };
    name = `${file.name.slice(0, -(ext.length + 1)).replace(/[\u0000-\u001f\u007f/\\]/g,"_").trim().slice(0,145) || "attachment"}.${ext}`;
    key = `${user.id}/${crypto.randomUUID()}`;
    const { error } = await db.storage.from(COMMUNITY_BUCKET).upload(key,file,{contentType:mime, upsert:false, cacheControl:"0"});
    if (error) return { error: "The attachment could not be uploaded. Check your connection and try again." };
  }
  const { data, error } = await db.rpc("community_publish",{
    p_scope: scope || null, p_group:group || null, p_parent:parent || null,
    p_title:title || null, p_body:body, p_file_key:key, p_file_name:name,
  });
  if (error || !data) {
    if (key) await db.storage.from(COMMUNITY_BUCKET).remove([key]);
    return { error: error?.code === "42501" ? "You don’t have permission to post here. If this is a group, join it first." : "Your message wasn’t saved. Check your connection, or wait a minute before trying again." };
  }
  activePaths();
  const base = text(form,"surface") === "staff" ? "/admin/community" : "/dashboard/messages";
  redirect(`${base}?thread=${parent || data}${parent ? "#replies" : ""}`);
}

export async function communityControl(_: Status, form: FormData): Promise<Status> {
  const action = text(form,"intent"), id = uuid(text(form,"id")), enabled = text(form,"enabled") === "true";
  const { db, user } = await getContext();
  if (!user) return { error: "Sign in to continue." };
  if (action === "create-group") {
    const name = text(form,"name"), description = text(form,"description");
    if (name.length < 3 || name.length > 70 || description.length < 8 || description.length > 500) return { error: "Enter a group name (3–70 characters) and a description (8–500 characters)." };
    const { data, error } = await db.rpc("community_create_group", { p_name:name, p_description:description });
    if (error || !data) return { error: error?.code === "23505" ? "A group with that name already exists." : "The group could not be created. Check permissions or try again later." };
    activePaths();
    redirect(`/dashboard/messages?view=groups&group=${data}`);
  }
  if (!id) return { error: "Invalid request." };
  const result = action === "membership" ? await db.rpc("community_join_group", { p_group:id, p_join:enabled })
    : action === "follow" ? await db.rpc("community_follow", { p_post:id, p_follow:enabled })
    : action === "moderate-group" ? await db.rpc("community_moderate_group", { p_group:id, p_hidden:enabled })
    : action === "moderate" ? await db.rpc("community_moderate", { p_post:id, p_hidden:enabled }) : null;
  if (!result || result.error) return { error: "Could not complete this action. Check your permissions and try again." };
  activePaths();
  return {};
}

type Db = Awaited<ReturnType<typeof createClient>>;
type Upload = { key: string | null; type: string | null; error?: string };

async function uploadMedia(db: Db, userId: string, file: FormDataEntryValue | null, allowed: string[]): Promise<Upload> {
  if (!(file instanceof File) || !file.size) return { key: null, type: null };
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const mime = Object.hasOwn(COMMUNITY_FILES, ext) ? COMMUNITY_FILES[ext as keyof typeof COMMUNITY_FILES] : null;
  const label = allowed.some((type) => VIDEO_TYPES.includes(type)) ? "JPG, PNG, WebP, MP4 or WebM" : "JPG, PNG or WebP";
  const limit = allowed.some((type) => VIDEO_TYPES.includes(type)) ? "25 MB" : "3 MB";
  if (!mime || !allowed.includes(mime) || file.size > sizeLimitFor(mime)) return { key: null, type: null, error: `Choose a ${label} file up to ${limit}.` };
  if (!validSignature(new Uint8Array(await file.slice(0,12).arrayBuffer()),ext)) return { key: null, type: null, error: "The file does not match the selected format." };
  const key = `${userId}/${crypto.randomUUID()}`;
  const { error } = await db.storage.from(COMMUNITY_BUCKET).upload(key,file,{contentType:mime, upsert:false, cacheControl:"0"});
  if (error) return { key: null, type: null, error: "The file could not be uploaded. Check your connection and try again." };
  return { key, type: mime };
}

export async function saveCommunityProfile(_: Status, form: FormData): Promise<Status> {
  const bio = text(form,"bio"), area = text(form,"study_area");
  const interests = text(form,"interests").split(",").map((tag) => tag.trim()).filter(Boolean);
  if (bio.length > 160) return { error: "Keep your bio to 160 characters or fewer." };
  if (area.length > 80) return { error: "Keep your study area to 80 characters or fewer." };
  if (interests.length > 5 || interests.some((tag) => tag.length > 30)) return { error: "Add up to 5 interests, each 30 characters or fewer." };
  const { db, user } = await getContext();
  if (!user) return { error: "Sign in with a verified account to edit your profile." };
  const { data: current } = await db.from("community_profiles").select("photo_key,photo_type").eq("user_id",user.id).maybeSingle();
  const upload = await uploadMedia(db, user.id, form.get("photo"), PHOTO_TYPES);
  if (upload.error) return { error: upload.error };
  const { error } = await db.rpc("community_save_profile", {
    p_bio: bio, p_study_area: area || null, p_interests: interests,
    p_photo_key: upload.key ?? current?.photo_key ?? null, p_photo_type: upload.type ?? current?.photo_type ?? null,
  });
  if (error) {
    if (upload.key) await db.storage.from(COMMUNITY_BUCKET).remove([upload.key]);
    return { error: error.code === "22023" ? error.message : "Your profile could not be saved. Check the details and try again." };
  }
  if (upload.key && current?.photo_key && current.photo_key !== upload.key) await db.storage.from(COMMUNITY_BUCKET).remove([current.photo_key]);
  activePaths();
  return { ok: "Profile saved." };
}

export async function publishCommunityStory(_: Status, form: FormData): Promise<Status> {
  const body = text(form,"body");
  if (body.length > 280) return { error: "Keep stories to 280 characters or fewer." };
  const { db, user } = await getContext();
  if (!user) return { error: "Sign in with a verified account to share a story." };
  const upload = await uploadMedia(db, user.id, form.get("image"), [...PHOTO_TYPES, ...VIDEO_TYPES]);
  if (upload.error) return { error: upload.error };
  if (!body && !upload.key) return { error: "Add some text or an image to share a story." };
  const { error } = await db.rpc("community_publish_story", { p_body: body, p_image_key: upload.key, p_image_type: upload.type });
  if (error) {
    if (upload.key) await db.storage.from(COMMUNITY_BUCKET).remove([upload.key]);
    return { error: error.code === "22023" ? error.message : "Your story could not be shared. Check your connection and try again." };
  }
  activePaths();
  return { ok: "Story shared. It stays visible for 24 hours." };
}

export async function communitySocialAction(_: Status, form: FormData): Promise<Status> {
  const intent = text(form,"intent"), id = uuid(text(form,"id")), enabled = text(form,"enabled") === "true";
  const value = Number(text(form,"value"));
  const { db, user } = await getContext();
  if (!user) return { error: "Sign in to continue." };
  if (intent === "mark-read") {
    const { error } = await db.rpc("community_mark_notifications_read");
    if (error) return { error: "Could not update your activity. Try again." };
    activePaths();
    return {};
  }
  if (!id) return { error: "Invalid request." };
  if (intent === "delete-story") {
    const { data, error } = await db.rpc("community_delete_story", { p_story: id });
    if (error) return { error: "This story could not be removed." };
    if (data) await db.storage.from(COMMUNITY_BUCKET).remove([data]);
    activePaths();
    return { ok: "Story removed." };
  }
  const result = intent === "follow-student" ? await db.rpc("community_follow_student", { p_student:id, p_follow:enabled })
    : intent === "block" ? await db.rpc("community_block", { p_student:id, p_block:enabled })
    : intent === "dismiss" ? await db.rpc("community_dismiss_suggestion", { p_student:id })
    : intent === "react" ? await db.rpc("community_react", { p_post:id, p_value:[-1,0,1].includes(value) ? value : 0 })
    : intent === "moderate-story" ? await db.rpc("community_moderate_story", { p_story:id, p_hidden:enabled }) : null;
  if (!result || result.error) return { error: "Could not complete this action. Check your permissions and try again." };
  activePaths();
  return {};
}
