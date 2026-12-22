import type { R2Bucket } from '@cloudflare/workers-types';

/** ส่งไฟล์จาก R2 — ใช้ทั้งใน route /media/* และใน worker.ts (ตัวย่อรูป) */
export async function serveMedia(bucket: R2Bucket, pathname: string, etag?: string | null): Promise<Response> {
  let key: string;
  try {
    key = decodeURIComponent(pathname.replace(/^\/media\//, ''));
  } catch {
    return new Response('Bad request', { status: 400 });
  }

  const object = await bucket.get(key, etag ? { onlyIf: { etagDoesNotMatch: etag.replace(/^W\/|"/g, '') } } : {});
  if (!object) return new Response('Not found', { status: 404 });

  const out = new Headers();
  out.set('Content-Type', object.httpMetadata?.contentType ?? 'application/octet-stream');
  out.set('ETag', object.httpEtag);
  // browser 1 วัน, edge cache 30 วัน — ถ้าเปลี่ยนรูปให้ใช้ชื่อไฟล์ใหม่
  out.set('Cache-Control', 'public, max-age=86400, s-maxage=2592000');
  out.set('X-Content-Type-Options', 'nosniff');

  // ไม่มี body = ETag ตรงกับของ browser
  if (!('body' in object)) return new Response(null, { status: 304, headers: out });
  return new Response(object.body as unknown as ReadableStream, { headers: out });
}
