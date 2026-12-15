import { NextRequest, NextResponse } from 'next/server';

export async function GET(_req: NextRequest) {
  return NextResponse.json({ count: 0, liked: false });
}

export async function POST(_req: NextRequest) {
  return NextResponse.json({ count: 0, liked: false, disabled: true }, { status: 503 });
}
