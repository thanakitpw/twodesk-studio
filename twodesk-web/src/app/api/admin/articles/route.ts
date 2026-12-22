import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const category = searchParams.get('category');
  const status = searchParams.get('status');
  const search = searchParams.get('search');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '10');

  const query = db.select('articles').order('published_at', 'desc').limit(limit, (page - 1) * limit);
  if (category && category !== 'all') query.eq('category', category);
  if (status && status !== 'all') query.eq('status', status);
  if (search) query.search(['title_en', 'title_th'], search);

  const { data, count, error } = await query.allWithCount();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    articles: data,
    total: count,
    page,
    limit,
    totalPages: Math.ceil((count ?? 0) / limit),
  });
}

export async function POST(request: NextRequest) {
  const { data, error } = await db.insert('articles', await request.json());
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
