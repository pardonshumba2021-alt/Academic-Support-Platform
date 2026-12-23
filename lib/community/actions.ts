"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_FILES, COMMUNITY_ID, MAX_COMMUNITY_FILE, TOPICS } from "./data";

type Status = { error?: string };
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
    if (!mime || file.size > MAX_COMMUNITY_FILE) return { error: "Choose a JPG, PNG, WebP, PDF, DOCX or XLSX file up to 3 MB." };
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
