// =============================================================================
// /account � Your Digital Vault
//
// A comprehensive dashboard of the user's interests, engagement, and identity.
// Backed by Supabase auth. Tabs: Overview | Liked | Saved | History | Profile
// =============================================================================

import type { Metadata } from 'next';
import { SITE_CONFIG }     from '@/lib/site-config';
import VaultDashboard      from './VaultDashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title:       `Your Vault | ${SITE_CONFIG.name}`,
  description: `Your digital vault of interests, saved articles, reading history, and engagement on ${SITE_CONFIG.name}.`,
  robots:      { index: false, follow: false },
  openGraph: {
    title: `Your Vault | ${SITE_CONFIG.name}`,
    description: `Your digital vault of interests, saved articles, reading history, and engagement on ${SITE_CONFIG.name}.`,
    type: 'article',
    url: SITE_CONFIG.url,
    siteName: SITE_CONFIG.name,
    section: 'Science',
  },
  twitter: {
    card: 'summary_large_image',
    title: `Your Vault | ${SITE_CONFIG.name}`,
    description: `Your digital vault of interests, saved articles, reading history, and engagement on ${SITE_CONFIG.name}.`,
  },
};

export default function AccountPage() {
  return <VaultDashboard />;
}
