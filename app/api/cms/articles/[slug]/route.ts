import { NextResponse } from 'next/server';

const disabled = () => NextResponse.json({ error: 'CMS backend is disabled (Supabase removed).' }, { status: 503 });

export const GET = disabled;
export const PUT = disabled;
export const DELETE = disabled;
