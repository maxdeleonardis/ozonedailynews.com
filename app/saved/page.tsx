'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/hooks/use-auth';

interface SavedItem {
  id: string;
  slug: string;
  title: string | null;
  url: string | null;
  image: string | null;
  category: string | null;
  saved_at: string;
}

export default function SavedPage() {
  const { isAuth, loading, signIn } = useAuth();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && !isAuth) signIn();
  }, [loading, isAuth, signIn]);

  useEffect(() => {
    if (!isAuth) return;
    setFetching(true);
    fetch('/api/saves')
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => setItems([]))
      .finally(() => setFetching(false));
  }, [isAuth]);

  const handleRemove = async (slug: string) => {
    setItems((prev) => prev.filter((item) => item.slug !== slug));
    await fetch('/api/saves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    }).catch(() => {});
  };

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16">
        <div className="h-8 w-48 bg-gray-100 animate-pulse rounded" />
      </main>
    );
  }

  if (!isAuth) return null;

  return (
    <main className="max-w-3xl mx-auto px-4 py-10 sm:py-14">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-serif text-3xl font-black text-gray-900">Saved articles</h1>
          <p className="text-sm text-gray-500 mt-1">
            Articles you bookmarked across OzoneNews.
          </p>
        </div>
        <Link href="/account" className="text-sm font-medium text-blue-600 hover:underline">
          My Vault →
        </Link>
      </div>

      {fetching ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 bg-gray-100 animate-pulse rounded-lg" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-gray-200 rounded-lg p-8 text-center bg-white">
          <p className="text-sm text-gray-600">
            No saved articles yet. Click the <strong>Save</strong> button on any article to bookmark it here.
          </p>
          <Link href="/" className="inline-block mt-4 text-sm text-blue-600 hover:underline font-medium">
            ← Browse latest stories
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const href = item.url || `/${item.slug.replace(/^\/+/, '')}`;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 border border-gray-200 rounded-lg p-4 bg-white hover:border-gray-300 transition-colors"
              >
                <div className="min-w-0">
                  {item.category && (
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      {item.category}
                    </span>
                  )}
                  <Link href={href} className="block font-semibold text-gray-900 hover:underline truncate">
                    {item.title || item.slug}
                  </Link>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Saved {new Date(item.saved_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(item.slug)}
                  className="shrink-0 text-xs font-medium text-gray-500 hover:text-red-600 px-2.5 py-1.5 border border-gray-200 rounded"
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
