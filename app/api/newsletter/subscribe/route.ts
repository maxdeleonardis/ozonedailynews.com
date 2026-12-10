import { NextRequest, NextResponse } from 'next/server';

const BEEHIIV_API_KEY        = process.env.BEEHIIV_API_KEY;
const BEEHIIV_PUBLICATION_ID = process.env.NEXT_PUBLIC_BEEHIIV_PUBLICATION_ID;
const BEEHIIV_API_BASE       = 'https://api.beehiiv.com/v2';

export async function POST(req: NextRequest) {
  if (!BEEHIIV_API_KEY || !BEEHIIV_PUBLICATION_ID) {
    return NextResponse.json({ error: 'Newsletter not configured.' }, { status: 503 });
  }

  let email: string;
  let firstName = '';
  let lastName = '';
  let company = '';
  let sourceSlug = '';
  let sourceCategory = '';
  let isEnrichment = false;

  try {
    const body = await req.json();
    email          = (body.email ?? '').toString().trim().toLowerCase();
    firstName      = (body.firstName ?? body.first_name ?? '').toString().trim().slice(0, 80);
    lastName       = (body.lastName ?? body.last_name ?? '').toString().trim().slice(0, 80);
    company        = (body.company ?? '').toString().trim().slice(0, 120);
    sourceSlug     = (body.sourceSlug ?? '').toString().trim().slice(0, 160);
    sourceCategory = (body.sourceCategory ?? '').toString().trim().slice(0, 60);
    isEnrichment   = Boolean(body.isEnrichment);
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 422 });
  }

  const referer = req.headers.get('referer') ?? '';
  const utmSource = 'ozonedailynews.com';
  const utmMedium = sourceSlug
    ? `article:${sourceSlug}`
    : referer.includes('/newsletter')
      ? 'newsletter_page'
      : referer.includes('/account')
        ? 'account_page'
        : 'footer';
  const utmCampaign = sourceCategory
    ? `ozone_dispatch_${sourceCategory.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
    : 'ozone_dispatch_signup';

  const customFields: Array<{ name: string; value: string }> = [];
  if (firstName) customFields.push({ name: 'First Name', value: firstName });
  if (lastName)  customFields.push({ name: 'Last Name',  value: lastName });
  if (company)   customFields.push({ name: 'Company',    value: company });

  try {
    const res = await fetch(
      `${BEEHIIV_API_BASE}/publications/${BEEHIIV_PUBLICATION_ID}/subscriptions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${BEEHIIV_API_KEY}`,
        },
        body: JSON.stringify({
          email,
          utm_source:          utmSource,
          utm_medium:          utmMedium,
          utm_campaign:        utmCampaign,
          reactivate_existing: true,
          send_welcome_email:  !isEnrichment,
          ...(customFields.length > 0 && { custom_fields: customFields }),
        }),
      }
    );

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      console.error('[beehiiv] subscription error', res.status, data);
      return NextResponse.json(
        { error: 'Could not subscribe. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    console.error('[beehiiv] fetch error', err);
    return NextResponse.json(
      { error: 'Network error. Please try again.' },
      { status: 502 }
    );
  }
}
