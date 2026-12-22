import type { D1Database } from '@cloudflare/workers-types';
import { getBindings } from './cloudflare';

/**
 * Query builder ขนาดเล็กสำหรับ D1
 * คืน { data, count, error } และไม่ throw เพื่อให้หน้าเว็บใช้ข้อมูล fallback ได้
 *
 * ชื่อคอลัมน์ทุกตัวต้องอยู่ใน SCHEMA เพราะ body จาก admin ถูกส่งมาเป็นชื่อคอลัมน์โดยตรง
 */
type ColumnType = 'text' | 'json' | 'bool';

const text = (...names: string[]) =>
  Object.fromEntries(names.map((n) => [n, 'text' as ColumnType]));

const SCHEMA = {
  projects: {
    ...text(
      'id', 'title_th', 'title_en', 'slug', 'category', 'location_th', 'location_en', 'area_sqm',
      'year', 'description_th', 'description_en', 'cover_image', 'seo_title', 'seo_description',
      'status', 'sort_order', 'created_at', 'updated_at'
    ),
    content_th: 'json', content_en: 'json', images: 'json', image_groups: 'json', seo_keywords: 'json',
  },
  articles: {
    ...text(
      'id', 'title_th', 'title_en', 'slug', 'category', 'excerpt_th', 'excerpt_en', 'cover_image',
      'seo_title', 'seo_description', 'status', 'published_at', 'created_at', 'updated_at'
    ),
    content_th: 'json', content_en: 'json', seo_keywords: 'json',
  },
  media: text(
    'id', 'filename', 'url', 'folder', 'size_bytes', 'mime_type', 'width', 'height', 'alt_text', 'created_at'
  ),
  messages: {
    ...text('id', 'name', 'email', 'phone', 'project_type', 'message', 'created_at'),
    is_read: 'bool', is_archived: 'bool',
  },
  site_settings: { ...text('key', 'updated_at'), value: 'json' },
  page_views: text('id', 'path', 'created_at'),
} satisfies Record<string, Record<string, ColumnType>>;

export type Table = keyof typeof SCHEMA;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

interface Result<T> {
  data: T | null;
  count: number | null;
  error: { message: string } | null;
}

function columnType(table: Table, column: string): ColumnType {
  const columns = SCHEMA[table] as Record<string, ColumnType>;
  if (!Object.hasOwn(columns, column)) throw new Error(`Unknown column "${column}" on ${table}`);
  return columns[column];
}

function encode(table: Table, column: string, value: unknown) {
  const type = columnType(table, column);
  if (value === null || value === undefined) return null;
  if (type === 'json') return JSON.stringify(value);
  if (type === 'bool') return value ? 1 : 0;
  return value;
}

function decode(table: Table, row: Row): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(row)) {
    const type = columnType(table, column);
    if (value === null) out[column] = null;
    else if (type === 'json') out[column] = JSON.parse(value);
    else if (type === 'bool') out[column] = value === 1;
    else out[column] = value;
  }
  return out;
}

async function run<T>(table: Table, fn: (d1: D1Database) => Promise<Partial<Result<T>>>): Promise<Result<T>> {
  try {
    const { DB } = await getBindings();
    return { data: null, count: null, error: null, ...(await fn(DB)) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`[db] ${table}: ${message}`);
    return { data: null, count: null, error: { message } };
  }
}

class Select {
  private where: string[] = [];
  private params: unknown[] = [];
  private orderSql = '';
  private limitSql = '';

  constructor(private table: Table, private columns: string[] | '*') {}

  eq(column: string, value: unknown) {
    this.where.push(`"${column}" = ?`);
    this.params.push(encode(this.table, column, value));
    return this;
  }

  /** ค้นหาแบบไม่สนตัวพิมพ์ — ใช้ instr เพราะ D1 จำกัด LIKE pattern ไว้ 50 bytes (ไทย ~16 ตัวอักษร) */
  search(columns: string[], term: string) {
    columns.forEach((c) => columnType(this.table, c));
    this.where.push(`(${columns.map((c) => `instr(lower("${c}"), lower(?)) > 0`).join(' OR ')})`);
    this.params.push(...columns.map(() => term));
    return this;
  }

  order(column: string, direction: 'asc' | 'desc' = 'asc') {
    columnType(this.table, column);
    this.orderSql = ` ORDER BY "${column}" ${direction === 'desc' ? 'DESC' : 'ASC'} NULLS LAST`;
    return this;
  }

  limit(count: number, offset = 0) {
    this.limitSql = ` LIMIT ${Math.max(0, Math.trunc(count) || 0)} OFFSET ${Math.max(0, Math.trunc(offset) || 0)}`;
    return this;
  }

  private get filter() {
    return this.where.length ? ` WHERE ${this.where.join(' AND ')}` : '';
  }

  private get selectSql() {
    if (this.columns !== '*') this.columns.forEach((c) => columnType(this.table, c));
    const cols = this.columns === '*' ? '*' : this.columns.map((c) => `"${c}"`).join(', ');
    return `SELECT ${cols} FROM ${this.table}${this.filter}${this.orderSql}${this.limitSql}`;
  }

  private get countSql() {
    return `SELECT count(*) AS n FROM ${this.table}${this.filter}`;
  }

  all() {
    return run<Row[]>(this.table, async (d1) => {
      const { results } = await d1.prepare(this.selectSql).bind(...this.params).all<Row>();
      return { data: results.map((r) => decode(this.table, r)) };
    });
  }

  /** แถวตาม limit พร้อมจำนวนทั้งหมดก่อน limit */
  allWithCount() {
    return run<Row[]>(this.table, async (d1) => {
      const [rows, total] = await d1.batch<Row>([
        d1.prepare(this.selectSql).bind(...this.params),
        d1.prepare(this.countSql).bind(...this.params),
      ]);
      return { data: rows.results.map((r) => decode(this.table, r)), count: total.results[0].n };
    });
  }

  count() {
    return run<never>(this.table, async (d1) => ({
      count: await d1.prepare(this.countSql).bind(...this.params).first<number>('n'),
    }));
  }

  /** แถวเดียว — data เป็น null เมื่อไม่พบ */
  first() {
    return run<Row>(this.table, async (d1) => {
      const row = await d1.prepare(this.selectSql).bind(...this.params).first<Row>();
      return { data: row && decode(this.table, row) };
    });
  }
}

const HAS_UPDATED_AT: Table[] = ['projects', 'articles', 'site_settings'];

export const db = {
  select: (table: Table, columns: string[] | '*' = '*') => new Select(table, columns),

  insert(table: Table, values: Row) {
    return run<Row>(table, async (d1) => {
      const row: Row = table === 'page_views' ? { ...values } : { ...values, id: values.id || crypto.randomUUID() };
      // ข้าม undefined เพื่อให้ใช้ค่า DEFAULT ของตาราง
      const entries = Object.entries(row).filter(([, v]) => v !== undefined);
      const params = entries.map(([c, v]) => encode(table, c, v));
      const created = await d1
        .prepare(
          `INSERT INTO ${table} (${entries.map(([c]) => `"${c}"`).join(', ')}) VALUES (${entries.map(() => '?').join(', ')}) RETURNING *`
        )
        .bind(...params)
        .first<Row>();
      return { data: created && decode(table, created) };
    });
  },

  /** data เป็น null เมื่อไม่พบ id */
  update(table: Table, id: string, values: Row) {
    return run<Row>(table, async (d1) => {
      const row: Row = { ...values };
      if (HAS_UPDATED_AT.includes(table)) row.updated_at = new Date().toISOString();
      const entries = Object.entries(row).filter(([, v]) => v !== undefined);
      if (entries.length === 0) throw new Error('No data provided');
      const params = entries.map(([c, v]) => encode(table, c, v));
      const updated = await d1
        .prepare(`UPDATE ${table} SET ${entries.map(([c]) => `"${c}" = ?`).join(', ')} WHERE id = ? RETURNING *`)
        .bind(...params, id)
        .first<Row>();
      return { data: updated && decode(table, updated) };
    });
  },

  delete(table: Table, id: string) {
    return run<never>(table, async (d1) => {
      await d1.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
      return {};
    });
  },

  saveSettings(settings: Row) {
    return run<never>('site_settings', async (d1) => {
      const now = new Date().toISOString();
      const stmt = d1.prepare(
        'INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
      );
      await d1.batch(
        Object.entries(settings).map(([k, v]) => stmt.bind(k, encode('site_settings', 'value', v), now))
      );
      return {};
    });
  },
};
