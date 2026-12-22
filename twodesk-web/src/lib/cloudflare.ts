import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface Bindings {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
}

export async function getBindings(): Promise<Bindings> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as Bindings;
}
