import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_ID } from "@/lib/community/data";
import { mediaResponse } from "@/lib/community/media";

// Profile photos are served only after the row-level and storage rules confirm the viewer may see that student.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = new Headers({ "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff", "Cross-Origin-Resource-Policy":"same-origin" });
  const unavailable = () => new Response("Photo unavailable", { status:404, headers });
  if (!COMMUNITY_ID.test(id)) return unavailable();
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) return unavailable();
  const { data } = await db.from("community_profiles").select("photo_key,photo_type").eq("user_id", id).maybeSingle();
  if (!data?.photo_key || !data.photo_type) return unavailable();
  const { data: file, error } = await db.storage.from(COMMUNITY_BUCKET).download(data.photo_key);
  if (error || !file) return unavailable();
  return mediaResponse(file, data.photo_type, request.headers.get("range"), headers);
}
