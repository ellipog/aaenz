import PostalMime from "postal-mime";

/*
 * Mail for hi@aaen.studio.
 *
 * email(): Cloudflare Email Routing hands every message for hi@ to this worker. It is forwarded to
 * FORWARD_TO first, so the Gmail copy never depends on parsing or storage, then parsed and kept in D1.
 *
 * fetch(): the API /admin on aaen.studio reads and sends through, behind a bearer token (API_TOKEN).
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

type Attachment = { filename: string | null; mimeType: string; size: number };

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
      const attachments: Attachment[] = (mail.attachments ?? []).map((a) => ({
        filename: a.filename ?? null,
        mimeType: a.mimeType,
        size: typeof a.content === "string" ? a.content.length : a.content.byteLength,
      }));
      const date = mail.date ? Date.parse(mail.date) : NaN;
      await env.DB.prepare(
        `INSERT INTO messages (id, folder, from_addr, from_name, to_addr, cc, subject, date, text, html,
           attachments, message_id, in_reply_to, refs, size, unread, error)
         VALUES (?, 'inbox', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
        .bind(
          crypto.randomUUID(),
          mail.from?.address ?? message.from,
          mail.from?.name ?? null,
          (mail.to ?? []).map((a) => a.address).filter(Boolean).join(", ") || message.to,
          (mail.cc ?? []).map((a) => a.address).filter(Boolean).join(", ") || null,
          mail.subject ?? null,
          Number.isNaN(date) ? Date.now() : date,
          clip(mail.text),
          clip(mail.html),
          JSON.stringify(attachments),
          mail.messageId ?? null,
          mail.inReplyTo ?? null,
          mail.references ?? null,
          message.rawSize,
          forwardError,
        )
        .run();
    } catch (e) {
      // Kept as a bare row so a parse failure still shows in /admin.
      await env.DB.prepare(
        `INSERT INTO messages (id, folder, from_addr, to_addr, subject, date, size, unread, error)
         VALUES (?, 'inbox', ?, ?, ?, ?, ?, 1, ?)`,
      )
        .bind(crypto.randomUUID(), message.from, message.to, message.headers.get("subject"), Date.now(),
          message.rawSize, [forwardError, String(e)].filter(Boolean).join(" | "))
        .run();
    }

    if (forwardError) throw new Error(`forward failed: ${forwardError}`);
  },

  async fetch(req: Request, env: Env): Promise<Response> {
    if (!env.API_TOKEN || !timingSafeEqual(req.headers.get("authorization") ?? "", `Bearer ${env.API_TOKEN}`)) {
      return json({ error: "unauthorized" }, 401);
    }
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);

    if (req.method === "GET" && parts[0] === "messages" && parts.length === 1) {
      const folder = url.searchParams.get("folder") === "sent" ? "sent" : "inbox";
      const { results } = await env.DB.prepare(
        `SELECT id, folder, from_addr, from_name, to_addr, subject, date, unread, error,
           substr(coalesce(text, ''), 1, 160) AS preview
         FROM messages WHERE folder = ? ORDER BY date DESC LIMIT 200`,
      )
        .bind(folder)
        .all();
      return json({ messages: results });
    }

    if (req.method === "GET" && parts[0] === "messages" && parts.length === 2) {
      const row = await env.DB.prepare(`SELECT * FROM messages WHERE id = ?`).bind(parts[1]).first();
      if (!row) return json({ error: "not found" }, 404);
      if (row.unread) await env.DB.prepare(`UPDATE messages SET unread = 0 WHERE id = ?`).bind(parts[1]).run();
      return json({ message: { ...row, attachments: JSON.parse((row.attachments as string) || "[]") } });
    }

    if (req.method === "DELETE" && parts[0] === "messages" && parts.length === 2) {
      await env.DB.prepare(`DELETE FROM messages WHERE id = ?`).bind(parts[1]).run();
      return json({ ok: true });
    }

    if (req.method === "POST" && parts[0] === "send" && parts.length === 1) {
      return send(req, env);
    }

    if (parts[0] === "signature" && parts.length === 1) {
      if (req.method === "GET") return json({ signature: await getSignature(env), suggested: SUGGESTED });
      if (req.method === "PUT") {
        const body = (await req.json().catch(() => null)) as Partial<Signature> | null;
        const sig: Signature = { text: String(body?.text ?? "").slice(0, 2000), logo: Boolean(body?.logo) };
        await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('signature', ?)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
          .bind(JSON.stringify(sig))
          .run();
        return json({ ok: true });
      }
    }

    return json({ error: "not found" }, 404);
  },
} satisfies ExportedHandler<Env>;

async function send(req: Request, env: Env): Promise<Response> {
  const body = (await req.json().catch(() => null)) as {
    to?: string;
    subject?: string;
    text?: string;
    replyTo?: string;
  } | null;
  const to = (body?.to ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const subject = (body?.subject ?? "").trim();
  const text = body?.text ?? "";
  if (to.length === 0 || to.length > 20 || !to.every((a) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a))) {
    return json({ error: "Check the recipients." }, 400);
  }
  if (!subject || !text.trim()) return json({ error: "Subject and message are required." }, 400);

  // A reply carries the original's Message-ID so it threads in the recipient's client.
  let inReplyTo: string | null = null;
  let refs: string | null = null;
  if (body?.replyTo) {
    const orig = await env.DB.prepare(`SELECT message_id, refs FROM messages WHERE id = ?`)
      .bind(body.replyTo)
      .first<{ message_id: string | null; refs: string | null }>();
    if (orig?.message_id) {
      inReplyTo = orig.message_id;
      refs = [orig.refs, orig.message_id].filter(Boolean).join(" ");
    }
  }

  const headers: Record<string, string> = {};
  if (inReplyTo) headers["In-Reply-To"] = inReplyTo;
  if (refs) headers["References"] = refs;

  const sig = await getSignature(env);
  const fullText = sig.text.trim() ? `${text.trimEnd()}\n\n-- \n${sig.text.trim()}` : text;
  const html = `<div style="font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#111">${textToHtml(text)}${signatureHtml(sig)}</div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.FROM_ADDRESS, to, subject, text: fullText, html, headers }),
  });
  const out = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) return json({ error: out.message ?? `Resend answered ${res.status}` }, 502);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, folder, from_addr, to_addr, subject, date, text, html, attachments, message_id,
       in_reply_to, refs, unread, provider_id)
     VALUES (?, 'sent', ?, ?, ?, ?, ?, ?, '[]', NULL, ?, ?, 0, ?)`,
  )
    .bind(id, addressOf(env.FROM_ADDRESS), to.join(", "), subject, Date.now(), fullText, html, inReplyTo, refs,
      out.id ?? null)
    .run();
  return json({ ok: true, id });
}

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

function addressOf(from: string): string {
  return from.match(/<([^>]+)>/)?.[1] ?? from;
}

function clip(s: string | undefined): string | null {
  if (!s) return null;
  return s.length > BODY_LIMIT ? s.slice(0, BODY_LIMIT) : s;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}
