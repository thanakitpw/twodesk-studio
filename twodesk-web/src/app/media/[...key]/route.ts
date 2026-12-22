import { getBindings } from '@/lib/cloudflare';
import { serveMedia } from '@/lib/media';

export async function GET(request: Request) {
  const { MEDIA_BUCKET } = await getBindings();
  return serveMedia(MEDIA_BUCKET, new URL(request.url).pathname, request.headers.get('if-none-match'));
}
