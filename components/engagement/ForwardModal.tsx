'use client';

import { useState, useEffect } from 'react';

export interface NetworkUser {
  id: string;
  authUserId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  originSite: string;
  arcScore: number;
}

interface ForwardModalProps {
  open: boolean;
  onClose: () => void;
  articleSlug: string;
  articleTitle?: string;
  quotedText?: string;
  sourceUrls?: string[];
  label?: string;
}

export default function ForwardModal({
  open,
  onClose,
  articleSlug,
  articleTitle,
  quotedText,
  sourceUrls = [],
  label = 'Forward to Network Member',
}: ForwardModalProps) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<NetworkUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<NetworkUser | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMinimized(false);
    setSent(false);
    setError('');
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/users/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setUsers(d?.users ?? []))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: selected.authUserId,
          body: note.trim() || (quotedText ? 'Forwarded this comment/excerpt:' : 'Check out this article:'),
          articleSlug,
          articleTitle,
          quotedText,
          sourceUrls,
        }),
      });
      if (res.status === 401) {
        window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Could not forward.');
        return;
      }
      setSent(true);
      setNote('');
      setTimeout(() => {
        onClose();
      }, 900);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-label={label}
      className="fixed bottom-0 right-3 sm:right-6 z-50 w-[360px] max-w-[calc(100vw-1.5rem)] rounded-t-xl border border-b-0 border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-[0_-4px_24px_rgba(0,0,0,0.16)] flex flex-col overflow-hidden"
    >
      {/* LinkedIn-style docked header bar */}
      <div
        onClick={() => setMinimized((m) => !m)}
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-gray-900 text-white cursor-pointer select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <h3 className="text-xs font-bold tracking-wide truncate">
            {selected ? `To @${selected.username}` : label}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? 'Expand' : 'Minimize'}
            className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center text-xs text-gray-300 hover:text-white transition-colors"
          >
            {minimized ? '▴' : '▾'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center text-xs text-gray-300 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3.5 space-y-3 max-h-[460px] flex flex-col">
          {quotedText && (
            <blockquote className="rounded-lg border-l-4 border-[#0A66C2] bg-gray-50 dark:bg-gray-800 px-3 py-2 text-[11px] italic text-gray-700 dark:text-gray-200 line-clamp-2">
              &ldquo;{quotedText}&rdquo;
            </blockquote>
          )}

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, @handle, or origin site…"
            className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
          />

          <div className="max-h-40 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
            {loading ? (
              <p className="p-3 text-xs text-gray-400 text-center">Loading network users…</p>
            ) : users.length === 0 ? (
              <p className="p-3 text-xs text-gray-400 text-center">No matching users found.</p>
            ) : (
              users.map((u) => {
                const isSelected = selected?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelected(u)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected ? 'bg-[#0A66C2]/10 font-semibold' : 'hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-gray-900 dark:text-gray-100 font-semibold truncate">{u.displayName}</p>
                      <p className="text-[11px] text-gray-500 truncate">@{u.username}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                        {u.originSite}
                      </span>
                      <span className="text-[10px] font-bold text-[#5865F2]">{u.arcScore} ARC</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <form onSubmit={handleSend} className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-800">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={selected ? `Write a message to @${selected.username}…` : 'Select a member above first…'}
              rows={2}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs text-gray-900 dark:text-gray-100 resize-none focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
            />

            {error && <p className="text-xs text-red-600">{error}</p>}
            {sent && <p className="text-xs text-emerald-700 font-semibold">✓ Sent to @{selected?.username}!</p>}

            <div className="flex items-center justify-between gap-2">
              <a
                href="/messages"
                className="text-[11px] font-semibold text-[#0A66C2] hover:underline"
              >
                Open Inbox →
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selected || sending}
                  className="px-4 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold disabled:opacity-40 transition-colors"
                >
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
