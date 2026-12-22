/**
 * นำ backup จาก Supabase เข้า D1 + R2 (ในเครื่อง หรือของจริงถ้าใส่ --remote)
 *
 *   npx wrangler d1 migrations apply twodesk-db --local
 *   node scripts/import-supabase-backup.mjs <db_cluster.backup.gz> <storage.zip>
 *
 * รันซ้ำได้ แต่แถวที่ id/key ซ้ำจะถูกแทนที่ด้วยข้อมูลใน backup
 * ระวัง: --remote จะทับสิ่งที่แก้ผ่าน admin ไปแล้ว
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, relative, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { getPlatformProxy, unstable_readConfig } from 'wrangler';

const TABLES = ['projects', 'articles', 'media', 'messages', 'site_settings'];
const SKIP_COLUMNS = { media: ['uploaded_by'] };
const TEXT_ARRAYS = ['seo_keywords'];
const BOOLEANS = ['is_read', 'is_archived'];
const TIMESTAMPS = ['created_at', 'updated_at', 'published_at'];
const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml' };
const STORAGE_URL = /https:\/\/[a-z]+\.supabase\.co\/storage\/v1\/object\/public\//g;

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const [dumpPath, zipPath] = args.filter((a) => a !== '--remote');
if (!dumpPath || !zipPath) {
  console.error('usage: node scripts/import-supabase-backup.mjs <db.backup.gz> <storage.zip> [--remote]');
  process.exit(1);
}

const ESCAPES = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
const unescapeCopy = (v) => (v === '\\N' ? null : v.replace(/\\(.)/g, (_, c) => ESCAPES[c] ?? c));

/** '{a,"b c"}' → ['a', 'b c'] */
function parseTextArray(v) {
  const items = [];
  for (const m of v.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)) {
    items.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2]);
  }
  return items;
}

function convert(column, raw) {
  const value = unescapeCopy(raw);
  if (value === null) return null;
  if (TEXT_ARRAYS.includes(column)) return JSON.stringify(parseTextArray(value));
  if (BOOLEANS.includes(column)) return value === 't' ? 1 : 0;
  if (TIMESTAMPS.includes(column)) return new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString();
  return value.replace(STORAGE_URL, '/media/');
}

const lines = gunzipSync(readFileSync(dumpPath)).toString('utf8').split('\n');
const dir = mkdtempSync(join(tmpdir(), 'supabase-storage-'));

/** config ชั่วคราวที่ชี้ DB และ MEDIA_BUCKET ไปที่ของจริงบน Cloudflare */
function remoteConfig() {
  const { name, compatibility_date, d1_databases, r2_buckets } = unstable_readConfig({ config: 'wrangler.jsonc' });
  const configPath = join(dir, 'wrangler.json');
  const pick = (list, binding) => list.filter((b) => b.binding === binding).map((b) => ({ ...b, remote: true }));
  writeFileSync(configPath, JSON.stringify({
    name,
    compatibility_date,
    d1_databases: pick(d1_databases, 'DB').map(({ binding, database_name, database_id, remote }) => ({ binding, database_name, database_id, remote })),
    r2_buckets: pick(r2_buckets, 'MEDIA_BUCKET'),
  }));
  return { configPath, persist: false };
}

const { env, dispose } = await getPlatformProxy(remote ? remoteConfig() : {});
const filesDir = join(dir, 'files');

try {
  for (const table of TABLES) {
    const start = lines.findIndex((l) => l.startsWith(`COPY public.${table} (`));
    if (start < 0) throw new Error(`ไม่พบตาราง ${table} ใน backup`);
    const columns = lines[start].match(/\((.*)\)/)[1].split(', ').map((c) => c.replaceAll('"', ''));
    const rows = lines.slice(start + 1, lines.indexOf('\\.', start)).map((l) => l.split('\t'));
    const keep = columns.map((c, i) => [c, i]).filter(([c]) => !SKIP_COLUMNS[table]?.includes(c));
    const stmt = env.DB.prepare(
      `INSERT OR REPLACE INTO ${table} (${keep.map(([c]) => `"${c}"`).join(', ')}) VALUES (${keep.map(() => '?').join(', ')})`
    );
    if (rows.length) await env.DB.batch(rows.map((r) => stmt.bind(...keep.map(([c, i]) => convert(c, r[i])))));
    console.log(`${table}: ${rows.length}`);
  }

  execFileSync('unzip', ['-q', zipPath, '-d', filesDir]);
  // zip เก็บเป็น <project-ref>/<bucket>/<path> — ตัด project-ref ออกให้ตรงกับ URL /media/<bucket>/<path>
  const files = readdirSync(filesDir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  const upload = async (file) => {
    const path = join(file.parentPath, file.name);
    const key = relative(filesDir, path).split(sep).slice(1).join('/');
    const contentType = MIME[extname(file.name).toLowerCase()];
    if (!contentType) throw new Error(`ไม่รู้จักชนิดไฟล์: ${key}`);
    await env.MEDIA_BUCKET.put(key, readFileSync(path), { httpMetadata: { contentType } });
  };
  for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(upload));
  console.log(`files: ${files.length}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
  await dispose();
}
