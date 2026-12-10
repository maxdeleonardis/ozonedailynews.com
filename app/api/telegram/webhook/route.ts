// app/api/telegram/webhook/route.ts
// Ozone Daily Bot ("OZ") — Telegram Webhook
//
// Integrates Alfred / Alfanso / Alfasa SEO commands and writer draft intake
// directly into Telegram. Writer submissions are validated by Alfred Core and
// saved to Supabase as status='draft' for manual review in /admin before publishing.
//
// Env vars:
//   TELEGRAM_BOT_TOKEN        — BotFather token
//   TELEGRAM_WEBHOOK_SECRET   — Secret token verified via X-Telegram-Bot-Api-Secret-Token
//   TELEGRAM_ALLOWED_USER_IDS — Comma-separated Telegram numeric user IDs
//   TELEGRAM_WRITER_MAP       — Optional JSON map {"123456789": "teagen-salty"}

import { NextRequest, NextResponse } from 'next/server';
import { handleOzMessage } from '@/lib/telegram-oz';

export const dynamic = 'force-dynamic';

interface TelegramUpdate {
  message?: {
    message_id?: number;
    from?: { id?: number; username?: string; first_name?: string };
    chat?: { id?: number };
    text?: string;
    caption?: string;
    document?: { file_id?: string; file_name?: string; mime_type?: string };
  };
}

function parseWriterMap(): Record<string, string> {
  const raw = process.env.TELEGRAM_WRITER_MAP;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function isAuthorizedUser(userId: number | undefined, writerMap: Record<string, string>): boolean {
  if (!userId) return false;
  const idStr = String(userId);
  if (writerMap[idStr]) return true;

  const allowedRaw = process.env.TELEGRAM_ALLOWED_USER_IDS ?? '';
  const allowed = allowedRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowed.length === 0) return false;
  return allowed.includes(idStr);
}

async function sendTelegramReply(chatId: number, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;

  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text.slice(0, 4096),
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    }),
  }).catch((err) => {
    console.error('[telegram/webhook] sendMessage failed:', err);
  });
}

async function downloadTelegramJson(fileId: string): Promise<string | undefined> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return undefined;

  const metaRes = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
  if (!metaRes.ok) return undefined;
  const meta = (await metaRes.json()) as { ok?: boolean; result?: { file_path?: string } };
  const filePath = meta.result?.file_path;
  if (!meta.ok || !filePath) return undefined;

  const fileRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
  if (!fileRes.ok) return undefined;
  return fileRes.text();
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const headerSecret = req.headers.get('x-telegram-bot-api-secret-token');
    if (headerSecret !== secret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const msg = update.message;
  const chatId = msg?.chat?.id;
  const userId = msg?.from?.id;

  if (!msg || !chatId) {
    return NextResponse.json({ ok: true });
  }

  const writerMap = parseWriterMap();
  if (!isAuthorizedUser(userId, writerMap)) {
    await sendTelegramReply(
      chatId,
      `⛔ Unauthorized Telegram user ID (\`${userId ?? 'unknown'}\`). Ask an OzoneNews admin to add your ID to \`TELEGRAM_ALLOWED_USER_IDS\` or \`TELEGRAM_WRITER_MAP\`.`,
    );
    return NextResponse.json({ ok: true });
  }

  let documentJsonText: string | undefined;
  if (msg.document?.file_id) {
    const isJson =
      msg.document.file_name?.toLowerCase().endsWith('.json') ||
      msg.document.mime_type === 'application/json';
    if (!isJson) {
      await sendTelegramReply(chatId, '⚠️ Only `.json` article files are supported for file uploads.');
      return NextResponse.json({ ok: true });
    }
    documentJsonText = await downloadTelegramJson(msg.document.file_id);
  }

  const reply = await handleOzMessage({
    text: msg.text ?? msg.caption ?? '',
    documentJsonText,
    telegramUserId: userId,
    writerAuthorSlug: userId ? writerMap[String(userId)] : undefined,
  });

  await sendTelegramReply(chatId, reply);
  return NextResponse.json({ ok: true });
}
