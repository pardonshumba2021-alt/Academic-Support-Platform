import { NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  // Fixed destinations: never redirect to an untrusted `next` URL.
  const success = NextResponse.redirect(new URL("/reset-password", request.url));
  if (code) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        cookies: {
          getAll() { return request.cookies.getAll(); },
          setAll(cookies: { name: string; value: string; options: CookieOptions }[]) {
            cookies.forEach(({ name, value }) => request.cookies.set(name, value));
            cookies.forEach(({ name, value, options }) => success.cookies.set(name, value, options));
          },
        },
      },
    );
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return success;
    } catch { /* Never expose recovery codes, tokens, or provider details. */ }
  }
  return NextResponse.redirect(new URL("/reset-password?error=invalid_link", request.url));
}
