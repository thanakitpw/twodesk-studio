import { type NextRequest, NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { isAdmin } from "./lib/access";
import { routing } from "./i18n/routing";

const intlMiddleware = createIntlMiddleware(routing);

// ใช้ middleware.ts (edge) แทน proxy.ts ของ Next 16 เพราะ OpenNext บน Cloudflare
// รองรับ proxy แบบ Node.js แค่ขั้นทดลอง ส่วน middleware แบบ edge รองรับเต็ม
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // หน้า login เป็นของ Cloudflare Access — ที่นี่ตรวจซ้ำว่า request ผ่าน Access มาจริง
  if (/^\/(api\/)?admin(\/|$)/.test(pathname)) {
    if (await isAdmin(request.headers)) return NextResponse.next();
    return pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : new NextResponse("Forbidden", { status: 403 });
  }

  // Handle i18n for all other routes
  return intlMiddleware(request);
}

export const config = {
  matcher: [
    // Admin pages and admin API
    "/admin/:path*",
    "/api/admin/:path*",
    // Match all i18n routes (exclude api, media, _next, static files)
    "/((?!api|admin|media|_next|_vercel|.*\\..*).*)",
  ],
};
