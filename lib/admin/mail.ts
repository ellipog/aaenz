import "server-only";
import { requireAdmin } from "./auth";

/*
 * The mail worker (mail-worker/) keeps the mail; this is /admin's client for it.
 * MAIL_API_URL is the worker's address, MAIL_API_TOKEN its API_TOKEN secret.
 */

export type MailSummary = {
  id: string;
  folder: "inbox" | "sent";
  from_addr: string | null;
  from_name: string | null;
  to_addr: string | null;
  subject: string | null;
  date: number;
  unread: number;
  error: string | null;
  preview: string;
};

export type Mail = MailSummary & {
  cc: string | null;
  text: string | null;
  html: string | null;
  attachments: { filename: string | null; mimeType: string; size: number }[];
  message_id: string | null;
  size: number | null;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  await requireAdmin();
  const base = process.env.MAIL_API_URL;
  const token = process.env.MAIL_API_TOKEN;
  if (!base || !token) throw new Error("MAIL_API_URL / MAIL_API_TOKEN are not set");
  const res = await fetch(new URL(path, base), {
    ...init,
    cache: "no-store",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init?.headers },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new MailError(data.error ?? `mail worker answered ${res.status}`, res.status);
  return data;
}

export class MailError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function listMail(folder: "inbox" | "sent"): Promise<MailSummary[]> {
  return (await call<{ messages: MailSummary[] }>(`/messages?folder=${folder}`)).messages;
}

export async function getMail(id: string): Promise<Mail | null> {
  try {
    return (await call<{ message: Mail }>(`/messages/${encodeURIComponent(id)}`)).message;
  } catch (e) {
    if (e instanceof MailError && e.status === 404) return null;
    throw e;
  }
}

export async function deleteMail(id: string): Promise<void> {
  await call(`/messages/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export type Signature = { text: string; logo: boolean };

export async function getSignature() {
  return call<{ signature: Signature; suggested: Signature }>(`/signature`);
}

export async function saveSignature(sig: Signature): Promise<void> {
  await call(`/signature`, { method: "PUT", body: JSON.stringify(sig) });
}

export async function sendMail(input: { to: string; subject: string; text: string; replyTo?: string }) {
  return call<{ ok: true; id: string }>(`/send`, { method: "POST", body: JSON.stringify(input) });
}
