import { NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const type = request.nextUrl.searchParams.get("type");
  // Fixed allowlisted destinations: never redirect to an untrusted `next` URL.
  const target = type === "signup" ? "/login?verified=1" : "/reset-password";
  const failure = type === "signup" ? "/login?error=invalid_link" : "/reset-password?error=invalid_link";
  const success = NextResponse.redirect(new URL(target, request.url));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (code && url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookies: { name: string; value: string; options: CookieOptions }[]) {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          cookies.forEach(({ name, value, options }) => success.cookies.set(name, value, options));
        },
      },
    });
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return success;
    } catch {
      /* Never expose recovery codes, tokens, or provider details. */
    }
  }
  return NextResponse.redirect(new URL(failure, request.url));
}
