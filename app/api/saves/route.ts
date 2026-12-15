import { NextRequest, NextResponse } from 'next/server';

export async function GET(_req: NextRequest) {
  return NextResponse.json({ saved: false, items: [] });
}

export async function POST(_req: NextRequest) {
  return NextResponse.json({ saved: false, disabled: true }, { status: 503 });
}
