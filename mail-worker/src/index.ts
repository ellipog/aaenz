import PostalMime from "postal-mime";
import { oauthRoute } from "./oauth";
import { addressList, htmlToText, isAddress, replySubject, splitQuoted, subjectKey } from "./text";

/*
 * Mail for hi@aaen.studio.
 *
 * email(): Cloudflare Email Routing hands every message for hi@ to this worker. It is forwarded to
 * FORWARD_TO first, so the Gmail copy never depends on parsing or storage, then parsed, filed into its
 * conversation and kept in D1.
 *
 * fetch(): the API aaen.studio (/admin and /mcp) reads and sends through, behind a bearer token
 * (API_TOKEN). It also keeps the OAuth records for /mcp (src/oauth.ts).
 */

export interface Env {
  DB: D1Database;
  API_TOKEN: string;
  RESEND_API_KEY: string;
  FORWARD_TO: string;
  FROM_ADDRESS: string;
}

// D1 rows top out at 2 MB; bodies past this are cut (the Gmail copy keeps the full message).
const BODY_LIMIT = 700_000;
const DAY = 24 * 3600 * 1000;

type Attachment = { filename: string | null; mimeType: string; size: number };

type Row = Record<string, unknown>;

type MessageRow = {
  id: string;
  folder: "inbox" | "sent";
  thread_id: string | null;
  from_addr: string | null;
  from_name: string | null;
  to_addr: string | null;
  cc: string | null;
  subject: string | null;
  date: number;
  text: string | null;
  html: string | null;
  message_id: string | null;
  in_reply_to: string | null;
  refs: string | null;
  provider_id: string | null;
};

export default {
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    const raw = await new Response(message.raw).arrayBuffer();

    let forwardError: string | null = null;
    try {
      await message.forward(env.FORWARD_TO);
    } catch (e) {
      forwardError = String(e);
    }

    try {
      const mail = await PostalMime.parse(raw);
      // A copy of something already kept (a send to ourselves, a redelivery) isn't kept twice.
      const seen = mail.messageId
        ? await env.DB.prepare(`SELECT 1 FROM messages WHERE message_id = ?`).bind(mail.messageId).first()
        : null;
      if (!seen) await keepInbound(env, message, mail, forwardError);
    } catch (e) {
      // Kept as a bare row so a parse failure still shows in /admin.
      const subject = message.headers.get("subject");
      const threadId = await newThread(env, subject, [message.from], Date.now());
      await env.DB.prepare(
        `INSERT INTO messages (id, folder, thread_id, from_addr, to_addr, subject, date, size, unread, error)
         VALUES (?, 'inbox', ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
        .bind(crypto.randomUUID(), threadId, message.from, message.to, subject, Date.now(), message.rawSize,
          [forwardError, String(e)].filter(Boolean).join(" | "))
        .run();
    }

    if (forwardError) throw new Error(`forward failed: ${forwardError}`);
  },

  async fetch(req: Request, env: Env): Promise<Response> {
    if (!env.API_TOKEN || !timingSafeEqual(req.headers.get("authorization") ?? "", `Bearer ${env.API_TOKEN}`)) {
      return json({ error: "unauthorized" }, 401);
    }
    try {
      return await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "internal error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function keepInbound(
  env: Env,
  message: ForwardableEmailMessage,
  mail: Awaited<ReturnType<typeof PostalMime.parse>>,
  forwardError: string | null,
) {
  const attachments: Attachment[] = (mail.attachments ?? []).map((a) => ({
    filename: a.filename ?? null,
    mimeType: a.mimeType,
    size: typeof a.content === "string" ? a.content.length : a.content.byteLength,
  }));
  const parsed = mail.date ? Date.parse(mail.date) : NaN;
  const msg = {
    from_addr: mail.from?.address ?? message.from,
    to_addr: (mail.to ?? []).map((a) => a.address).filter(Boolean).join(", ") || message.to,
    cc: (mail.cc ?? []).map((a) => a.address).filter(Boolean).join(", ") || null,
    subject: mail.subject ?? null,
    date: Number.isNaN(parsed) ? Date.now() : parsed,
    message_id: mail.messageId ?? null,
    in_reply_to: mail.inReplyTo ?? null,
    refs: mail.references ?? null,
  };
  const threadId = await fileIntoThread(env, msg);
  await env.DB.prepare(
    `INSERT INTO messages (id, folder, thread_id, from_addr, from_name, to_addr, cc, subject, date, text, html,
       attachments, message_id, in_reply_to, refs, size, unread, error)
     VALUES (?, 'inbox', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  )
    .bind(crypto.randomUUID(), threadId, msg.from_addr, mail.from?.name ?? null, msg.to_addr, msg.cc, msg.subject,
      msg.date, clip(mail.text), clip(mail.html), JSON.stringify(attachments), msg.message_id, msg.in_reply_to,
      msg.refs, message.rawSize, forwardError)
    .run();
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function body<T>(req: Request): Promise<T> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") throw new HttpError(400, "expected a JSON object");
  return b as T;
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname.split("/").filter(Boolean);
  const m = req.method;
  const q = url.searchParams;

  if (p[0] === "oauth") return oauthRoute(req, env, p.slice(1));

  // conversations
  if (p[0] === "threads") {
    if (m === "GET" && p.length === 1) return json(await listThreads(env, q));
    if (m === "GET" && p.length === 2) return json(await getThread(env, p[1]));
    if (m === "PATCH" && p.length === 2) return json(await patchThread(env, p[1], await body(req)));
  }

  if (p[0] === "messages") {
    if (m === "GET" && p.length === 1) return json(await searchMessages(env, q));
    if (m === "GET" && p.length === 2) {
      const row = await env.DB.prepare(`SELECT * FROM messages WHERE id = ?`).bind(p[1]).first<Row>();
      if (!row) throw new HttpError(404, "no such message");
      return json({ message: withAttachments(row) });
    }
    if (m === "PATCH" && p.length === 2) {
      const b = await body<{ read?: boolean }>(req);
      if (typeof b.read === "boolean")
        await env.DB.prepare(`UPDATE messages SET unread = ? WHERE id = ?`).bind(b.read ? 0 : 1, p[1]).run();
      return json({ ok: true });
    }
    if (m === "DELETE" && p.length === 2) {
      const row = await env.DB.prepare(`SELECT thread_id FROM messages WHERE id = ?`).bind(p[1]).first<{ thread_id: string | null }>();
      await env.DB.prepare(`DELETE FROM messages WHERE id = ?`).bind(p[1]).run();
      if (row?.thread_id) await refreshThread(env, row.thread_id);
      return json({ ok: true, thread_id: row?.thread_id ?? null });
    }
  }

  if (m === "POST" && p[0] === "send" && p.length === 1) return json(await send(env, await body(req)));

  if (p[0] === "drafts") {
    if (m === "GET" && p.length === 1) return json(await listDrafts(env, q));
    if (m === "GET" && p.length === 2) return json({ draft: await getDraft(env, p[1]) });
    if (m === "POST" && p.length === 1) return json({ draft: await saveDraft(env, null, await body(req)) });
    if (m === "PATCH" && p.length === 2) return json({ draft: await saveDraft(env, p[1], await body(req)) });
    if (m === "DELETE" && p.length === 2) {
      await env.DB.prepare(`DELETE FROM drafts WHERE id = ?`).bind(p[1]).run();
      return json({ ok: true });
    }
    if (m === "POST" && p.length === 3 && p[2] === "send") {
      const d = await getDraft(env, p[1]);
      const b = await body<{ via?: string }>(req);
      const out = await send(env, {
        to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, text: d.text, replyTo: d.reply_to ?? undefined,
        via: b.via ?? d.created_via ?? undefined,
      });
      await env.DB.prepare(`DELETE FROM drafts WHERE id = ?`).bind(p[1]).run();
      return json(out);
    }
  }

  if (m === "GET" && p[0] === "labels") {
    const { results } = await env.DB.prepare(
      `SELECT DISTINCT j.value AS label FROM threads, json_each(threads.labels) AS j ORDER BY label`,
    ).all<{ label: string }>();
    return json({ labels: results.map((r) => r.label) });
  }

  if (p[0] === "signature" && p.length === 1) {
    if (m === "GET") return json({ signature: await getSignature(env), suggested: SUGGESTED });
    if (m === "PUT") {
      const b = await body<Partial<Signature>>(req);
      const sig: Signature = { text: String(b.text ?? "").slice(0, 2000), logo: Boolean(b.logo) };
      await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('signature', ?)
          ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
        .bind(JSON.stringify(sig))
        .run();
      return json({ ok: true });
    }
  }

  // Files every message into conversations again from scratch, oldest first (the migration).
  if (m === "POST" && p[0] === "rethread") return json(await rethread(env));

  throw new HttpError(404, "not found");
}

/* ---------- conversations ---------- */

function self(env: Env): string {
  return addressOf(env.FROM_ADDRESS).toLowerCase();
}

// Everyone on a message but us.
function participantsOf(env: Env, m: { from_addr?: string | null; to_addr?: string | null; cc?: string | null }): string[] {
  const me = self(env);
  return addressList([m.from_addr ?? "", ...(m.to_addr ?? "").split(","), ...(m.cc ?? "").split(",")])
    .map((a) => a.toLowerCase())
    .filter((a) => a && a !== me);
}

function messageIds(...vals: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const v of vals) for (const id of (v ?? "").match(/<[^<>\s]+>/g) ?? []) if (!out.includes(id)) out.push(id);
  return out;
}

async function newThread(env: Env, subject: string | null, participants: string[], date: number): Promise<string> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO threads (id, subject, subject_key, participants, last_date, created) VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, subject, subjectKey(subject), JSON.stringify(participants), date, date)
    .run();
  return id;
}

/*
 * The conversation a message belongs to: the one holding any Message-ID it names in In-Reply-To or
 * References; failing that, a recent one with the same subject and someone in common; failing that, a
 * new one. The conversation's date, participants and archived state are brought up to date.
 */
async function fileIntoThread(
  env: Env,
  m: { from_addr: string | null; to_addr: string | null; cc: string | null; subject: string | null; date: number;
    message_id: string | null; in_reply_to: string | null; refs: string | null },
  inbound = true,
): Promise<string> {
  const people = participantsOf(env, m);
  let threadId: string | null = null;

  // its own Message-ID too: a copy of something already kept (a send to ourselves) joins it
  const ids = messageIds(m.in_reply_to, m.refs, m.message_id);
  if (ids.length) {
    const hit = await env.DB.prepare(
      `SELECT thread_id FROM messages WHERE thread_id IS NOT NULL AND message_id IN (${ids.map(() => "?").join(",")})
       ORDER BY date DESC LIMIT 1`,
    )
      .bind(...ids)
      .first<{ thread_id: string }>();
    threadId = hit?.thread_id ?? null;
  }

  const key = subjectKey(m.subject);
  if (!threadId && key && people.length) {
    const { results } = await env.DB.prepare(
      `SELECT id, participants FROM threads WHERE subject_key = ? AND last_date > ? ORDER BY last_date DESC LIMIT 10`,
    )
      .bind(key, m.date - 90 * DAY)
      .all<{ id: string; participants: string }>();
    threadId = results.find((t) => (JSON.parse(t.participants) as string[]).some((a) => people.includes(a)))?.id ?? null;
  }

  if (!threadId) return newThread(env, m.subject, people, m.date);

  const t = await env.DB.prepare(`SELECT participants FROM threads WHERE id = ?`).bind(threadId).first<{ participants: string }>();
  const merged = Array.from(new Set([...(JSON.parse(t?.participants ?? "[]") as string[]), ...people]));
  // New mail in an archived conversation brings it back to the inbox, as in Gmail.
  await env.DB.prepare(
    `UPDATE threads SET participants = ?, last_date = max(last_date, ?), archived = CASE WHEN ? THEN 0 ELSE archived END
     WHERE id = ?`,
  )
    .bind(JSON.stringify(merged), m.date, inbound ? 1 : 0, threadId)
    .run();
  return threadId;
}

// After a delete: the date follows the newest message left; an empty conversation goes.
async function refreshThread(env: Env, id: string) {
  const r = await env.DB.prepare(`SELECT max(date) AS d FROM messages WHERE thread_id = ?`).bind(id).first<{ d: number | null }>();
  if (r?.d == null) await env.DB.prepare(`DELETE FROM threads WHERE id = ?`).bind(id).run();
  else await env.DB.prepare(`UPDATE threads SET last_date = ? WHERE id = ?`).bind(r.d, id).run();
}

const THREAD_COLUMNS = `t.id, t.subject, t.participants, t.archived, t.labels, t.last_date,
  (SELECT count(*) FROM messages WHERE thread_id = t.id) AS message_count,
  (SELECT count(*) FROM messages WHERE thread_id = t.id AND unread = 1) AS unread_count,
  (SELECT count(*) FROM messages WHERE thread_id = t.id AND folder = 'sent') AS sent_count,
  (SELECT substr(coalesce(text, ''), 1, 200) FROM messages WHERE thread_id = t.id ORDER BY date DESC LIMIT 1) AS snippet,
  (SELECT coalesce(from_name, from_addr) FROM messages WHERE thread_id = t.id ORDER BY date DESC LIMIT 1) AS last_from,
  (SELECT folder FROM messages WHERE thread_id = t.id ORDER BY date DESC LIMIT 1) AS last_folder`;

function threadOut(r: Row) {
  return { ...r, participants: JSON.parse(String(r.participants ?? "[]")), labels: JSON.parse(String(r.labels ?? "[]")) };
}

function page(q: URLSearchParams, max = 100) {
  const limit = Math.min(Math.max(Number(q.get("limit")) || 25, 1), max);
  const offset = Math.max(Number(q.get("offset")) || 0, 0);
  return { limit, offset };
}

async function listThreads(env: Env, q: URLSearchParams) {
  const folder = q.get("folder") ?? "inbox";
  const where: string[] = [];
  const args: unknown[] = [];
  if (folder === "inbox") where.push(`t.archived = 0 AND EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND folder = 'inbox')`);
  else if (folder === "archived") where.push(`t.archived = 1`);
  else if (folder === "sent") where.push(`EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND folder = 'sent')`);
  if (q.get("unread") === "1") where.push(`EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND unread = 1)`);
  const label = q.get("label");
  if (label) {
    where.push(`EXISTS (SELECT 1 FROM json_each(t.labels) WHERE value = ?)`);
    args.push(label);
  }
  const text = q.get("q")?.trim();
  if (text) {
    const like = `%${text.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    where.push(`(t.subject LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND
      (from_addr LIKE ? ESCAPE '\\' OR from_name LIKE ? ESCAPE '\\' OR to_addr LIKE ? ESCAPE '\\' OR cc LIKE ? ESCAPE '\\'
       OR subject LIKE ? ESCAPE '\\' OR text LIKE ? ESCAPE '\\')))`);
    args.push(like, like, like, like, like, like, like);
  }
  const { limit, offset } = page(q);
  const { results } = await env.DB.prepare(
    `SELECT ${THREAD_COLUMNS} FROM threads t ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY t.last_date DESC LIMIT ? OFFSET ?`,
  )
    .bind(...args, limit + 1, offset)
    .all<Row>();
  const more = results.length > limit;
  return { threads: results.slice(0, limit).map(threadOut), next_offset: more ? offset + limit : null };
}

async function getThread(env: Env, id: string) {
  const t = await env.DB.prepare(`SELECT ${THREAD_COLUMNS} FROM threads t WHERE t.id = ?`).bind(id).first<Row>();
  if (!t) throw new HttpError(404, "no such conversation");
  const { results } = await env.DB.prepare(`SELECT * FROM messages WHERE thread_id = ? ORDER BY date ASC`).bind(id).all<Row>();
  return { thread: threadOut(t), messages: results.map(withAttachments) };
}

async function patchThread(env: Env, id: string, b: { archived?: boolean; read?: boolean; add_labels?: string[]; remove_labels?: string[]; labels?: string[] }) {
  const t = await env.DB.prepare(`SELECT labels FROM threads WHERE id = ?`).bind(id).first<{ labels: string }>();
  if (!t) throw new HttpError(404, "no such conversation");
  if (typeof b.archived === "boolean") await env.DB.prepare(`UPDATE threads SET archived = ? WHERE id = ?`).bind(b.archived ? 1 : 0, id).run();
  if (b.read === true) await env.DB.prepare(`UPDATE messages SET unread = 0 WHERE thread_id = ?`).bind(id).run();
  if (b.read === false)
    await env.DB.prepare(
      `UPDATE messages SET unread = 1 WHERE id = (SELECT id FROM messages WHERE thread_id = ? AND folder = 'inbox' ORDER BY date DESC LIMIT 1)`,
    ).bind(id).run();
  if (b.labels || b.add_labels || b.remove_labels) {
    const clean = (xs: unknown) => (Array.isArray(xs) ? xs.map((x) => String(x).trim().toLowerCase().slice(0, 40)).filter(Boolean) : []);
    let labels: string[] = b.labels ? clean(b.labels) : JSON.parse(t.labels);
    labels = Array.from(new Set([...labels, ...clean(b.add_labels)])).filter((l) => !clean(b.remove_labels).includes(l));
    await env.DB.prepare(`UPDATE threads SET labels = ? WHERE id = ?`).bind(JSON.stringify(labels.slice(0, 20)), id).run();
  }
  return getThread(env, id).then((r) => ({ thread: r.thread }));
}

async function searchMessages(env: Env, q: URLSearchParams) {
  const where: string[] = [];
  const args: unknown[] = [];
  const folder = q.get("folder");
  if (folder === "inbox" || folder === "sent") {
    where.push(`folder = ?`);
    args.push(folder);
  }
  const like = (v: string) => `%${v.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const text = q.get("q")?.trim();
  if (text) {
    where.push(`(subject LIKE ? ESCAPE '\\' OR text LIKE ? ESCAPE '\\' OR from_addr LIKE ? ESCAPE '\\' OR from_name LIKE ? ESCAPE '\\' OR to_addr LIKE ? ESCAPE '\\')`);
    args.push(like(text), like(text), like(text), like(text), like(text));
  }
  const from = q.get("from")?.trim();
  if (from) {
    where.push(`(from_addr LIKE ? ESCAPE '\\' OR from_name LIKE ? ESCAPE '\\')`);
    args.push(like(from), like(from));
  }
  const to = q.get("to")?.trim();
  if (to) {
    where.push(`(to_addr LIKE ? ESCAPE '\\' OR cc LIKE ? ESCAPE '\\')`);
    args.push(like(to), like(to));
  }
  const after = Number(q.get("after"));
  if (after) {
    where.push(`date >= ?`);
    args.push(after);
  }
  const before = Number(q.get("before"));
  if (before) {
    where.push(`date < ?`);
    args.push(before);
  }
  const { limit, offset } = page(q, 200);
  const { results } = await env.DB.prepare(
    `SELECT id, folder, thread_id, from_addr, from_name, to_addr, cc, subject, date, unread, error, sent_via, attachments,
       substr(coalesce(text, ''), 1, 200) AS preview
     FROM messages ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY date DESC LIMIT ? OFFSET ?`,
  )
    .bind(...args, limit + 1, offset)
    .all<Row>();
  const more = results.length > limit;
  return { messages: results.slice(0, limit).map(withAttachments), next_offset: more ? offset + limit : null };
}

function withAttachments(r: Row) {
  return { ...r, attachments: JSON.parse(String(r.attachments || "[]")) };
}

async function rethread(env: Env) {
  // Sent mail stored before this kept no Message-ID: Resend knows the one recipients saw.
  const { results: missing } = await env.DB.prepare(
    `SELECT id, provider_id FROM messages WHERE folder = 'sent' AND message_id IS NULL AND provider_id IS NOT NULL`,
  ).all<{ id: string; provider_id: string }>();
  for (const r of missing) {
    const mid = await resendMessageId(env, r.provider_id, 1);
    if (mid) await env.DB.prepare(`UPDATE messages SET message_id = ? WHERE id = ?`).bind(mid, r.id).run();
  }

  await env.DB.prepare(`UPDATE messages SET thread_id = NULL`).run();
  await env.DB.prepare(`DELETE FROM threads`).run();
  const { results } = await env.DB.prepare(
    `SELECT id, folder, from_addr, to_addr, cc, subject, date, message_id, in_reply_to, refs FROM messages ORDER BY date ASC`,
  ).all<MessageRow>();
  for (const r of results) {
    const id = await fileIntoThread(env, r, r.folder === "inbox");
    await env.DB.prepare(`UPDATE messages SET thread_id = ? WHERE id = ?`).bind(id, r.id).run();
  }
  const c = await env.DB.prepare(`SELECT count(*) AS n FROM threads`).first<{ n: number }>();
  return { messages: results.length, threads: c?.n ?? 0, message_ids_recovered: missing.length };
}

/* ---------- sending ---------- */

type SendInput = {
  to?: unknown;
  cc?: unknown;
  bcc?: unknown;
  subject?: string | null;
  text?: string | null;
  replyTo?: string; // our id of the message being answered
  replyAll?: boolean;
  via?: string; // "admin", or the connected app's name
};

async function resendMessageId(env: Env, providerId: string, tries: number): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 400 * i));
    const res = await fetch(`https://api.resend.com/emails/${providerId}`, {
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}` },
    });
    if (res.ok) {
      const e = (await res.json().catch(() => ({}))) as { message_id?: string | null };
      if (e.message_id) return e.message_id;
    }
  }
  return null;
}

/** Who a reply goes to: the sender (and, for reply-all, everyone else on it), never ourselves. */
function replyRecipients(env: Env, orig: MessageRow, all: boolean) {
  const me = self(env);
  const not = (xs: string[], ...drop: string[]) =>
    xs.filter((a) => a.toLowerCase() !== me && !drop.map((d) => d.toLowerCase()).includes(a.toLowerCase()));
  if (orig.folder === "sent") {
    return { to: not(addressList(orig.to_addr ?? "")), cc: all ? not(addressList(orig.cc ?? "")) : [] };
  }
  const to = not(addressList(orig.from_addr ?? ""));
  const cc = all ? not(addressList([...(orig.to_addr ?? "").split(","), ...(orig.cc ?? "").split(",")]), ...to) : [];
  return { to, cc };
}

function quoteOf(orig: MessageRow) {
  const body = splitQuoted(orig.text ?? (orig.html ? htmlToText(orig.html) : "")).main;
  const when = new Date(orig.date).toUTCString().replace(" GMT", " UTC");
  const who = orig.from_name ? `${orig.from_name} <${orig.from_addr}>` : (orig.from_addr ?? "");
  return { head: `On ${when}, ${who} wrote:`, body };
}

async function send(env: Env, b: SendInput) {
  let orig: MessageRow | null = null;
  if (b.replyTo) {
    orig = await env.DB.prepare(`SELECT * FROM messages WHERE id = ?`).bind(b.replyTo).first<MessageRow>();
    if (!orig) throw new HttpError(404, "the message being answered is gone");
  }

  let to = addressList(b.to);
  let cc = addressList(b.cc);
  const bcc = addressList(b.bcc);
  if (orig && to.length === 0) {
    const r = replyRecipients(env, orig, Boolean(b.replyAll));
    to = r.to;
    if (cc.length === 0) cc = r.cc;
  }
  const everyone = [...to, ...cc, ...bcc];
  if (to.length === 0) throw new HttpError(400, "Give at least one recipient.");
  if (everyone.length > 50 || !everyone.every(isAddress)) throw new HttpError(400, "Check the recipients.");

  const subject = (b.subject ?? "").trim() || (orig ? replySubject(orig.subject) : "");
  const text = (b.text ?? "").trimEnd();
  if (!subject) throw new HttpError(400, "A subject is required.");
  if (!text.trim()) throw new HttpError(400, "The message is empty.");

  // A reply names what it answers, so it threads on the other side (and here).
  const headers: Record<string, string> = {};
  let inReplyTo: string | null = null;
  let refs: string | null = null;
  if (orig?.message_id) {
    inReplyTo = orig.message_id;
    refs = messageIds(orig.refs ?? (orig.in_reply_to ?? null), orig.message_id).join(" ");
    headers["In-Reply-To"] = inReplyTo;
    headers["References"] = refs;
  }

  const sig = await getSignature(env);
  const sigText = sig.text.trim() ? `\n\n-- \n${sig.text.trim()}` : "";
  const quote = orig ? quoteOf(orig) : null;
  const fullText =
    text + sigText + (quote ? `\n\n${quote.head}\n${quote.body.split("\n").map((l) => `> ${l}`).join("\n")}` : "");
  const html =
    `<div style="font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#111">` +
    `${textToHtml(text)}${signatureHtml(sig)}` +
    (quote
      ? `<div class="gmail_quote" style="margin-top:24px"><div style="color:#555">${escapeHtml(quote.head)}</div>` +
        `<blockquote class="gmail_quote" style="margin:4px 0 0 0;padding-left:12px;border-left:2px solid #ccc;color:#555">${textToHtml(quote.body)}</blockquote></div>`
      : "") +
    `</div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.FROM_ADDRESS, to, cc: cc.length ? cc : undefined, bcc: bcc.length ? bcc : undefined, subject, text: fullText, html, headers }),
  });
  const out = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) throw new HttpError(502, out.message ?? `Resend answered ${res.status}`);

  // The Message-ID recipients see is the one Amazon SES gives it; Resend reports it once accepted.
  const messageId = out.id ? await resendMessageId(env, out.id, 4) : null;
  const date = Date.now();
  const row = { from_addr: self(env), to_addr: to.join(", "), cc: cc.join(", ") || null, subject, date, message_id: messageId, in_reply_to: inReplyTo, refs };
  const threadId = orig?.thread_id
    ? await fileIntoKnownThread(env, orig.thread_id, row)
    : await fileIntoThread(env, row, false);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, folder, thread_id, from_addr, to_addr, cc, bcc, subject, date, text, html, attachments,
       message_id, in_reply_to, refs, unread, provider_id, sent_via)
     VALUES (?, 'sent', ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 0, ?, ?)`,
  )
    .bind(id, threadId, row.from_addr, row.to_addr, row.cc, bcc.join(", ") || null, subject, date, fullText, html,
      messageId, inReplyTo, refs, out.id ?? null, b.via ?? null)
    .run();
  return { ok: true, id, thread_id: threadId, message_id: messageId };
}

async function fileIntoKnownThread(env: Env, threadId: string, m: { from_addr: string; to_addr: string; cc: string | null; date: number }) {
  const t = await env.DB.prepare(`SELECT participants FROM threads WHERE id = ?`).bind(threadId).first<{ participants: string }>();
  if (!t) return fileIntoThread(env, { ...m, subject: null, message_id: null, in_reply_to: null, refs: null }, false);
  const merged = Array.from(new Set([...(JSON.parse(t.participants) as string[]), ...participantsOf(env, m)]));
  await env.DB.prepare(`UPDATE threads SET participants = ?, last_date = max(last_date, ?) WHERE id = ?`)
    .bind(JSON.stringify(merged), m.date, threadId)
    .run();
  return threadId;
}

/* ---------- drafts ---------- */

type Draft = {
  id: string; thread_id: string | null; reply_to: string | null; to: string[]; cc: string[]; bcc: string[];
  subject: string; text: string; created: number; updated: number; created_via: string | null;
};

function draftOut(r: Row): Draft {
  return {
    id: String(r.id), thread_id: (r.thread_id as string) ?? null, reply_to: (r.reply_to as string) ?? null,
    to: addressList(r.to_addr ?? ""), cc: addressList(r.cc ?? ""), bcc: addressList(r.bcc ?? ""),
    subject: String(r.subject ?? ""), text: String(r.text ?? ""), created: Number(r.created), updated: Number(r.updated),
    created_via: (r.created_via as string) ?? null,
  };
}

async function getDraft(env: Env, id: string): Promise<Draft> {
  const r = await env.DB.prepare(`SELECT * FROM drafts WHERE id = ?`).bind(id).first<Row>();
  if (!r) throw new HttpError(404, "no such draft");
  return draftOut(r);
}

async function listDrafts(env: Env, q: URLSearchParams) {
  const { limit, offset } = page(q);
  const { results } = await env.DB.prepare(`SELECT * FROM drafts ORDER BY updated DESC LIMIT ? OFFSET ?`).bind(limit + 1, offset).all<Row>();
  const more = results.length > limit;
  return { drafts: results.slice(0, limit).map(draftOut), next_offset: more ? offset + limit : null };
}

async function saveDraft(env: Env, id: string | null, b: SendInput) {
  const now = Date.now();
  if (id) {
    const d = await getDraft(env, id);
    const to = b.to !== undefined ? addressList(b.to) : d.to;
    const cc = b.cc !== undefined ? addressList(b.cc) : d.cc;
    const bcc = b.bcc !== undefined ? addressList(b.bcc) : d.bcc;
    await env.DB.prepare(`UPDATE drafts SET to_addr = ?, cc = ?, bcc = ?, subject = ?, text = ?, updated = ? WHERE id = ?`)
      .bind(to.join(", "), cc.join(", "), bcc.join(", "), b.subject ?? d.subject, b.text ?? d.text, now, id)
      .run();
    return getDraft(env, id);
  }
  let orig: MessageRow | null = null;
  if (b.replyTo) {
    orig = await env.DB.prepare(`SELECT * FROM messages WHERE id = ?`).bind(b.replyTo).first<MessageRow>();
    if (!orig) throw new HttpError(404, "the message being answered is gone");
  }
  let to = addressList(b.to);
  let cc = addressList(b.cc);
  if (orig && to.length === 0) {
    const r = replyRecipients(env, orig, Boolean(b.replyAll));
    to = r.to;
    if (cc.length === 0) cc = r.cc;
  }
  const newId = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO drafts (id, thread_id, reply_to, to_addr, cc, bcc, subject, text, created, updated, created_via)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId, orig?.thread_id ?? null, orig?.id ?? null, to.join(", "), cc.join(", "), addressList(b.bcc).join(", "),
      (b.subject ?? "").trim() || (orig ? replySubject(orig.subject) : ""), b.text ?? "", now, now, b.via ?? null)
    .run();
  return getDraft(env, newId);
}

/* ---------- signature ---------- */

type Signature = { text: string; logo: boolean };

const SUGGESTED: Signature = { text: "Elliot\nAaen Studios", logo: true };

const LOGO_URL = "https://aaen.studio/assets/logo-mark.png";

async function getSignature(env: Env): Promise<Signature> {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'signature'`).first<{ value: string }>();
  return row ? (JSON.parse(row.value) as Signature) : SUGGESTED;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Plain text as HTML: quoted lines (> …) greyed, line breaks kept.
function textToHtml(text: string): string {
  return text
    .split("\n")
    .map((l) => (l.startsWith(">") ? `<span style="color:#777">${escapeHtml(l)}</span>` : escapeHtml(l)))
    .join("<br>");
}

// The mark beside the lines; the first line bold, a bare domain or address linked.
function signatureHtml(sig: Signature): string {
  const lines = sig.text.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return "";
  const body = lines
    .map((l, i) => {
      const e = escapeHtml(l);
      let v = e;
      if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(l)) v = `<a href="mailto:${e}" style="color:#555">${e}</a>`;
      else if (/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(l))
        v = `<a href="${l.startsWith("http") ? e : `https://${e}`}" style="color:#555;text-decoration:none">${e}</a>`;
      return i === 0 ? `<strong style="color:#111">${v}</strong>` : v;
    })
    .join("<br>");
  const logo = sig.logo
    ? `<td style="padding-right:14px;vertical-align:top"><img src="${LOGO_URL}" width="40" height="40" alt="Aaen Studios" style="display:block;border:0"></td>`
    : "";
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;font-size:13px;line-height:1.5;color:#555"><tr>${logo}<td style="${sig.logo ? "border-left:1px solid #ddd;padding-left:14px;" : ""}vertical-align:top">${body}</td></tr></table>`;
}

/* ---------- helpers ---------- */

function addressOf(from: string): string {
  return from.match(/<([^>]+)>/)?.[1] ?? from;
}

function clip(s: string | undefined): string | null {
  if (!s) return null;
  return s.length > BODY_LIMIT ? s.slice(0, BODY_LIMIT) : s;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}
