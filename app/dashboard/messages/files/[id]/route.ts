import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_ID } from "@/lib/community/data";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = new Headers({ "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff", "Cross-Origin-Resource-Policy":"same-origin" });
  const unavailable = () => new Response("Attachment unavailable", { status:404, headers });
  if (!COMMUNITY_ID.test(id)) return unavailable();
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) return unavailable();
  const { data } = await db.from("community_posts").select("attachment_key,attachment_name,attachment_type").eq("id",id).maybeSingle();
  if (!data?.attachment_key) return unavailable();
  const { data:file, error } = await db.storage.from(COMMUNITY_BUCKET).download(data.attachment_key);
  if (error || !file) return unavailable();
  const name = (String(data.attachment_name).replace(/[\u0000-\u001f\u007f/\\]/g,"_").slice(0,160) || "attachment").toWellFormed();
  const image = ["image/jpeg","image/png","image/webp"].includes(data.attachment_type) && new URL(request.url).searchParams.get("preview") === "1";
  headers.set("Content-Type", image ? data.attachment_type : "application/octet-stream");
  headers.set("Content-Disposition", `${image ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g,(c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(file, { headers });
}
