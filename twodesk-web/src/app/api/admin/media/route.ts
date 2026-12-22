import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get('search');

  const query = db.select('media').order('created_at', 'desc');
  if (search) query.search(['filename', 'alt_text'], search);

  const { data, error } = await query.all();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ media: data });
}

export async function POST(request: NextRequest) {
  const { url, alt_text, filename, size_bytes, mime_type } = await request.json();
  if (!url) return NextResponse.json({ error: 'URL is required' }, { status: 400 });

  const { data, error } = await db.insert('media', {
    url,
    alt_text: alt_text || '',
    filename: filename || url.split('/').pop() || 'untitled',
    size_bytes: size_bytes || null,
    mime_type: mime_type || 'image/jpeg',
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
