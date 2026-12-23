import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_ID, isMediaType } from "@/lib/community/data";
import { mediaResponse } from "@/lib/community/media";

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
  // Images and videos stream inline for the signed-in viewer's own page; everything else downloads.
  const media = isMediaType(data.attachment_type) && new URL(request.url).searchParams.get("preview") === "1";
  if (media && data.attachment_type) return mediaResponse(file, data.attachment_type, request.headers.get("range"), headers);
  const name = (String(data.attachment_name).replace(/[\u0000-\u001f\u007f/\\]/g,"_").slice(0,160) || "attachment").toWellFormed();
  headers.set("Content-Type", "application/octet-stream");
  headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g,(c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(file, { headers });
}
