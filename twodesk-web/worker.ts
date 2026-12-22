/**
 * Entry ของ Cloudflare Worker
 *
 * ส่ง request ทั้งหมดให้ handler ที่ OpenNext สร้าง (.open-next/worker.js)
 * เพิ่มแค่ redirect ไปโดเมนหลักแบบ https ซึ่งเดิม Vercel ทำให้จากการตั้งค่าโดเมน
 */
import { serveMedia } from "./src/lib/media";
// @ts-expect-error: ไฟล์นี้ถูกสร้างตอน build
import { default as handler } from "./.open-next/worker.js";

// โดเมนหลักคือแบบไม่มี www
const CANONICAL_HOST = "twodesk-studio.com";

interface Env {
  ASSETS: Fetcher;
  MEDIA_BUCKET: R2Bucket;
}

/**
 * ตัวย่อรูป (/_next/image) ของ OpenNext อ่านรูปในเว็บผ่าน ASSETS เท่านั้น
 * จึงให้ ASSETS ส่ง /media/* จาก R2 ด้วย
 */
function withMedia(env: Env): Env {
  const ASSETS = {
    fetch(input: RequestInfo | URL, init?: RequestInit) {
      const { pathname } = new URL(input instanceof Request ? input.url : input);
      return pathname.startsWith("/media/")
        ? serveMedia(env.MEDIA_BUCKET, pathname)
        : env.ASSETS.fetch(input, init);
    },
  } as Fetcher;
  return { ...env, ASSETS };
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const isOurDomain = url.hostname === CANONICAL_HOST || url.hostname === `www.${CANONICAL_HOST}`;
    if (isOurDomain && (url.hostname !== CANONICAL_HOST || url.protocol === "http:")) {
      url.hostname = CANONICAL_HOST;
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    return handler.fetch(request, withMedia(env), ctx);
  },
};

// @ts-expect-error: ไฟล์นี้ถูกสร้างตอน build
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
