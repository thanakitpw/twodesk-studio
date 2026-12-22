import { createRemoteJWKSet, jwtVerify } from 'jose';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/**
 * ตรวจ JWT ที่ Cloudflare Access แนบมากับ request
 * ถ้ายังไม่ได้ตั้งค่า ACCESS_TEAM_DOMAIN / ACCESS_AUD จะปฏิเสธทุก request
 */
export async function isAdmin(headers: Headers): Promise<boolean> {
  // `next dev` เท่านั้น — production build จะเป็น 'production' เสมอ
  if (process.env.NODE_ENV === 'development') return true;

  const teamDomain = process.env.ACCESS_TEAM_DOMAIN; // เช่น https://twodesk.cloudflareaccess.com
  const audience = process.env.ACCESS_AUD;
  const token = headers.get('cf-access-jwt-assertion');
  if (!teamDomain || !audience || !token) return false;

  try {
    jwks ??= createRemoteJWKSet(new URL('/cdn-cgi/access/certs', teamDomain));
    await jwtVerify(token, jwks, { issuer: teamDomain, audience });
    return true;
  } catch {
    return false;
  }
}
