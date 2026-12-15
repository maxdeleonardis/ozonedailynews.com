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

  useEffect(() => {
    if (!open) return;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border-2 border-black bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-gray-900">📤 {label}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold text-gray-400 hover:text-gray-800"
          >
            ✕ Close
          </button>
        </div>

        {quotedText && (
          <blockquote className="rounded-lg border-l-4 border-[#0A66C2] bg-gray-50 p-3 text-xs italic text-gray-700 line-clamp-3">
            &ldquo;{quotedText}&rdquo;
          </blockquote>
        )}

        <div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all users by name, @handle, or origin site…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
          />
        </div>

        <div className="max-h-48 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl">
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
                    isSelected ? 'bg-[#0A66C2]/10 font-semibold' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-gray-900 font-semibold truncate">{u.displayName}</p>
                    <p className="text-[11px] text-gray-500 truncate">@{u.username}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200">
                      {u.originSite}
                    </span>
                    <span className="text-[10px] font-bold text-[#5865F2]">{u.arcScore} ARC</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="space-y-3">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={selected ? `Add a note for @${selected.username}…` : 'Select a member above first…'}
            rows={2}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 resize-none focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
          />

          {error && <p className="text-xs text-red-600">{error}</p>}
          {sent && <p className="text-xs text-emerald-700 font-semibold">✓ Sent to @{selected?.username}!</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selected || sending}
              className="px-4 py-2 rounded-lg bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold disabled:opacity-40"
            >
              {sending ? 'Sending…' : 'Send Forward'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
