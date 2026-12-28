'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface MessageItem {
  id: string;
  isMe: boolean;
  body: string;
  articleSlug: string | null;
  articleTitle: string | null;
  quotedText: string | null;
  sourceUrls: string[];
  siteDomain: string;
  createdAt: string;
}

interface ThreadItem {
  partnerId: string;
  name: string;
  handle: string;
  avatarUrl: string;
  originSite: string;
  arcScore: number;
  unreadCount: number;
  lastMessage: string;
  lastAt: string;
  messages: MessageItem[];
}

interface DirectoryUser {
  id: string;
  authUserId: string;
  username: string;
  displayName: string;
  originSite: string;
  arcScore: number;
}

export default function MessagesPage() {
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);

  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Network directory modal/picker for starting a new DM
  const [showDirectory, setShowDirectory] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [dirUsers, setDirUsers] = useState<DirectoryUser[]>([]);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/messages', { cache: 'no-store' });
      if (res.status === 401) {
        setUnauthenticated(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const list: ThreadItem[] = data.threads ?? [];
        setThreads(list);
        setActivePartnerId((prev) => prev ?? list[0]?.partnerId ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!showDirectory) return;
    fetch(`/api/users/search?q=${encodeURIComponent(dirQuery)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDirUsers(d?.users ?? []))
      .catch(() => {});
  }, [showDirectory, dirQuery]);

  const activeThread = threads.find((t) => t.partnerId === activePartnerId) ?? null;

  const filteredThreads = threads.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.handle.toLowerCase().includes(search.toLowerCase()) ||
      t.originSite.toLowerCase().includes(search.toLowerCase()),
  );

  async function selectThread(partnerId: string) {
    setActivePartnerId(partnerId);
    setThreads((prev) => prev.map((t) => (t.partnerId === partnerId ? { ...t, unreadCount: 0 } : t)));
    fetch('/api/messages', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId }),
    }).catch(() => {});
  }

  function startConversationWith(u: DirectoryUser) {
    setShowDirectory(false);
    const existing = threads.find((t) => t.partnerId === u.authUserId);
    if (existing) {
      selectThread(u.authUserId);
      return;
    }
    const stub: ThreadItem = {
      partnerId: u.authUserId,
      name: u.displayName,
      handle: u.username,
      avatarUrl: '',
      originSite: u.originSite,
      arcScore: u.arcScore,
      unreadCount: 0,
      lastMessage: 'Start a conversation…',
      lastAt: new Date().toISOString(),
      messages: [],
    };
    setThreads((prev) => [stub, ...prev]);
    setActivePartnerId(u.authUserId);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !activeThread || sending) return;
    setSending(true);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: activeThread.partnerId,
          body: draft.trim(),
        }),
      });
      if (res.ok) {
        const { message } = await res.json();
        const newMsg: MessageItem = {
          id: message.id,
          isMe: true,
          body: message.body,
          articleSlug: message.article_slug,
          articleTitle: message.article_title,
          quotedText: message.quoted_text,
          sourceUrls: message.source_urls ?? [],
          siteDomain: message.site_domain,
          createdAt: message.created_at,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.partnerId === activeThread.partnerId
              ? { ...t, lastMessage: newMsg.body, lastAt: newMsg.createdAt, messages: [...t.messages, newMsg] }
              : t,
          ),
        );
        setDraft('');
      }
    } finally {
      setSending(false);
    }
  }

  if (unauthenticated) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-black text-gray-900">Direct Messaging</h1>
        <p className="text-sm text-gray-600">
          Sign in to message members across `.com`, `.org`, and the wider network, and forward articles or quotes.
        </p>
        <Link
          href="/login?redirect=/messages"
          className="inline-block rounded-lg bg-[#0A66C2] text-white text-sm font-bold px-5 py-2.5 hover:bg-[#004182]"
        >
          Sign in to Continue
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-black tracking-tight text-gray-900">Messaging</h1>
          <p className="text-xs text-gray-500">
            Forward articles, comments, and quotes directly to members across the ObjectiveWire network.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDirectory((s) => !s)}
          className="rounded-lg bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold px-3.5 py-2"
        >
          + New Message / Browse Users
        </button>
      </div>

      {showDirectory && (
        <div className="mb-4 rounded-xl border-2 border-black bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-gray-700">
              All Network Users (Showing Origin Site)
            </span>
            <button type="button" onClick={() => setShowDirectory(false)} className="text-xs text-gray-400 hover:text-gray-800">
              ✕ Close
            </button>
          </div>
          <input
            type="text"
            value={dirQuery}
            onChange={(e) => setDirQuery(e.target.value)}
            placeholder="Filter by name, @handle, or origin site (objectivewire.com, objectivewire.org, ozone, bazil, origin, obsidian)…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
          />
          <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-lg">
            {dirUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => startConversationWith(u)}
                className="w-full flex items-center justify-between px-3 py-2 text-left text-xs hover:bg-gray-50"
              >
                <div>
                  <span className="font-bold text-gray-900">{u.displayName}</span>{' '}
                  <span className="text-gray-500">@{u.username}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold">
                    {u.originSite}
                  </span>
                  <span className="text-[10px] font-bold text-[#5865F2]">{u.arcScore} ARC</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* LinkedIn-style Two-Pane Container */}
      <div className="grid grid-cols-1 md:grid-cols-12 border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden min-h-[540px]">
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-gray-200 flex flex-col">
          <div className="p-3 border-b border-gray-200">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              className="w-full rounded-lg bg-gray-100 px-3 py-1.5 text-xs text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
            />
          </div>
          <div className="divide-y divide-gray-100 overflow-y-auto flex-1">
            {loading ? (
              <p className="p-4 text-xs text-gray-400">Loading conversations…</p>
            ) : filteredThreads.length === 0 ? (
              <p className="p-4 text-xs text-gray-500">
                No conversations yet. Click <strong>+ New Message / Browse Users</strong> or use <strong>📤 Forward</strong> on any comment.
              </p>
            ) : (
              filteredThreads.map((t) => {
                const isActive = t.partnerId === activeThread?.partnerId;
                return (
                  <button
                    key={t.partnerId}
                    type="button"
                    onClick={() => selectThread(t.partnerId)}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors ${
                      isActive ? 'bg-[#0A66C2]/5 border-l-4 border-l-[#0A66C2]' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                      {t.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-gray-900 truncate">{t.name}</span>
                        {t.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#0A66C2] text-white text-[10px] font-bold">
                            {t.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-gray-100 text-gray-700">
                          {t.originSite}
                        </span>
                        <span className="text-[10px] font-semibold text-[#5865F2]">{t.arcScore} ARC</span>
                      </div>
                      <p className="text-xs mt-1 truncate text-gray-500">{t.lastMessage}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="md:col-span-8 flex flex-col justify-between">
          {!activeThread ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-gray-400">
              Select a conversation or start a new message.
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs">
                    {activeThread.name.charAt(0)}
                  </div>
                  <div>
                    <Link href={`/u/${activeThread.handle}`} className="text-sm font-bold text-gray-900 hover:underline">
                      {activeThread.name}
                    </Link>
                    <p className="text-[11px] text-gray-500">
                      @{activeThread.handle} · {activeThread.originSite} · {activeThread.arcScore} ARC
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-4 space-y-4 overflow-y-auto bg-gray-50/40">
                {activeThread.messages.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.isMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        m.isMe ? 'bg-[#0A66C2] text-white' : 'bg-white border border-gray-200 text-gray-800'
                      }`}
                    >
                      <p>{m.body}</p>
                      {(m.articleSlug || m.quotedText) && (
                        <div className="mt-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3 text-gray-900">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                            {m.siteDomain}
                          </div>
                          {m.articleSlug && (
                            <Link
                              href={`/${m.articleSlug}`}
                              className="text-xs font-bold text-[#0A66C2] hover:underline block"
                            >
                              {m.articleTitle || `/${m.articleSlug}`}
                            </Link>
                          )}
                          {m.quotedText && (
                            <blockquote className="mt-1.5 pl-2.5 border-l-2 border-[#0A66C2] text-xs italic text-gray-700">
                              &ldquo;{m.quotedText}&rdquo;
                            </blockquote>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSend} className="p-3 border-t border-gray-200 bg-white flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message…"
                  className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0A66C2]/40"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold px-4 py-2 disabled:opacity-40"
                >
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
