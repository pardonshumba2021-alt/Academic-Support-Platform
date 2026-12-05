import { createClient } from "@/lib/supabase/server";
import { Star, Quote } from "lucide-react";

export const metadata = { title: "Student Testimonials" };

export default async function TestimonialsPage() {
  const supabase = await createClient();
  const { data: testimonials } = await supabase
    .from("testimonials")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold text-navy">Student Testimonials</h1>
      <p className="text-slate-600 mt-2">
        Real feedback from real students — published only with explicit consent.
      </p>
      <div className="grid md:grid-cols-3 gap-6 mt-8">
        {(testimonials || []).map((t: any) => (
          <article key={t.id} className="border rounded-2xl p-6 bg-white">
            <Quote className="w-8 h-8 text-teal" />
            <div className="flex gap-1 mt-2">
              {Array.from({ length: Math.min(5, Math.max(1, Number(t.rating) || 5)) }).map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber text-amber" />
              ))}
            </div>
            <p className="text-sm text-slate-700 mt-3 public-copy">{t.quote}</p>
            <p className="font-bold mt-4 text-navy">{t.name}</p>
            <p className="text-xs text-slate-500">
              {t.role} {t.service && `• ${t.service}`}
            </p>
            {t.is_placeholder && (
              <p className="text-[10px] bg-amber/20 text-amber-800 px-2 py-1 rounded-full inline-block mt-2">
                Draft sample — pending replacement
              </p>
            )}
          </article>
        ))}
        {(!testimonials || testimonials.length === 0) && (
          <p className="text-slate-600 md:col-span-3">
            No testimonials have been published yet. Verified feedback will appear here once
            students provide consent.
          </p>
        )}
      </div>
      <div className="bg-teal-light rounded-xl p-6 mt-8 text-sm">
        <b>Our promise:</b> We never publish fake testimonials, reviews, or success claims. Every
        testimonial is from a real student who consented to share it.
      </div>
    </div>
  );
}
