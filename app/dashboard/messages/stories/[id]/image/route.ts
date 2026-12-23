import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_BUCKET, COMMUNITY_ID } from "@/lib/community/data";

// Story images follow the same follower-only rules as the story itself, enforced by storage policies.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = new Headers({ "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff", "Cross-Origin-Resource-Policy":"same-origin" });
  const unavailable = () => new Response("Story image unavailable", { status:404, headers });
  if (!COMMUNITY_ID.test(id)) return unavailable();
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) return unavailable();
  const { data } = await db.from("community_stories").select("image_key,image_type").eq("id", id).maybeSingle();
  if (!data?.image_key || !data.image_type) return unavailable();
  const { data: file, error } = await db.storage.from(COMMUNITY_BUCKET).download(data.image_key);
  if (error || !file) return unavailable();
  headers.set("Content-Type", data.image_type);
  headers.set("Content-Disposition", "inline");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(file, { headers });
}
