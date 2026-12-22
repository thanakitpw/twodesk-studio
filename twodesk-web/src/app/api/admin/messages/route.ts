import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  const filter = request.nextUrl.searchParams.get('filter') || 'all';

  const query = db.select('messages').order('created_at', 'desc');
  if (filter === 'unread') query.eq('is_read', false).eq('is_archived', false);
  if (filter === 'archived') query.eq('is_archived', true);
  if (filter === 'all') query.eq('is_archived', false);

  const { data, count, error } = await query.allWithCount();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ messages: data, total: count });
}
