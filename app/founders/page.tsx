import { publicConfig } from "@/lib/management/public-config";

export const metadata = { title: "The Founders" };

export default async function Page() {
  const c = await publicConfig();
  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <h1 className="text-3xl font-bold text-navy">The founders</h1>
      <div className="grid md:grid-cols-2 gap-7 mt-8">
        {["pardon", "tatenda"].map((k) => {
          const bio = String(c.founders[`${k}_bio`] || "").trim();
          return (
            <article className="border rounded-xl p-7" key={k}>
              <h2 className="font-bold text-xl text-navy">{c.founders[`${k}_name`]}</h2>
              <div className="public-copy text-slate-600 mt-5">
                {bio || "Co-Founder — biography will be published here once confirmed by the owners."}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
