import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(req: NextRequest) {
  const platform = (req.nextUrl.searchParams.get("platform") || "windows").toLowerCase();
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    req.nextUrl.origin ||
    "https://academic-support-platform-5gfn.vercel.app"
  ).replace(/\/+$/, "");

  if (platform === "macos" || platform === "mac") {
    const webloc = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>URL</key>
  <string>${escapeXml(siteUrl)}/</string>
</dict>
</plist>
`;
    return new NextResponse(webloc, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="Academic-Support-Platform.webloc"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (platform === "linux") {
    const desktop = `[Desktop Entry]
Version=1.0
Type=Link
Name=Academic Support Platform
Comment=Integrity-led academic guidance, order tracking, and appointments
URL=${siteUrl}/
Icon=web-browser
`;
    return new NextResponse(desktop, {
      status: 200,
      headers: {
        "Content-Type": "application/x-desktop; charset=utf-8",
        "Content-Disposition": 'attachment; filename="Academic-Support-Platform.desktop"',
        "Cache-Control": "no-store",
      },
    });
  }

  const winUrl = `[InternetShortcut]\r\nURL=${siteUrl}/\r\nIconIndex=0\r\n`;
  return new NextResponse(winUrl, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="Academic-Support-Platform.url"',
      "Cache-Control": "no-store",
    },
  });
}
