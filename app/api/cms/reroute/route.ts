import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ error: 'CMS reroute is disabled (Supabase removed).' }, { status: 503 });
}
