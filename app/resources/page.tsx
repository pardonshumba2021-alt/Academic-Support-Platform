import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Resources & Learning Guides" };

export default async function Page() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_posts")
    .select("id,title,excerpt,body")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="mx-auto max-w-4xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">Resources &amp; learning guides</h1>
      <div className="space-y-7 mt-8">
        {(data || []).map((r) => (
          <article key={r.id} className="border rounded-xl p-6">
            <h2 className="text-xl font-semibold text-navy">{r.title}</h2>
            {r.excerpt && <p className="text-slate-500 my-4">{r.excerpt}</p>}
            <div className="public-copy text-slate-700">{r.body}</div>
          </article>
        ))}
        {!data?.length && (
          <p className="text-slate-600">
            {error ? "Resources are temporarily unavailable." : "No articles have been published yet."}
          </p>
        )}
      </div>
    </div>
  );
}
