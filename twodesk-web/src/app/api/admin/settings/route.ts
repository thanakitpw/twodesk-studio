import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/admin/settings — return all site_settings as { key: value } object
export async function GET() {
  const { data, error } = await db.select('site_settings', ['key', 'value']).all();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(Object.fromEntries((data ?? []).map((row) => [row.key, row.value])));
}

// PUT /api/admin/settings — upsert multiple settings { key: value, ... }
export async function PUT(request: NextRequest) {
  const body = await request.json();
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }
  if (Object.keys(body).length === 0) {
    return NextResponse.json({ error: 'No data provided' }, { status: 400 });
  }

  const { error } = await db.saveSettings(body);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
