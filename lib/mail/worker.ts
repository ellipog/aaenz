import "server-only";

/*
 * The mail worker (mail-worker/) keeps the mail and the OAuth records; this is the site's client for it.
 * It does no access checks of its own: /admin goes through lib/admin/mail.ts (signed-in session) and
 * /mcp through lib/mcp (an OAuth token). MCP_API_URL is the worker's address, MAIL_API_TOKEN its secret.
 */

export type Attachment = { filename: string | null; mimeType: string; size: number };

export type Message = {
  id: string;
  folder: "inbox" | "sent";
  thread_id: string | null;
  from_addr: string | null;
  from_name: string | null;
  to_addr: string | null;
  cc: string | null;
  bcc: string | null;
  subject: string | null;
  date: number;
  text: string | null;
  html: string | null;
  attachments: Attachment[];
  message_id: string | null;
  in_reply_to: string | null;
  unread: number;
  error: string | null;
  sent_via: string | null;
};

export type MessageSummary = Omit<Message, "text" | "html" | "message_id" | "in_reply_to"> & { preview: string };

export type Thread = {
  id: string;
  subject: string | null;
  participants: string[];
  archived: number;
  labels: string[];
  last_date: number;
  message_count: number;
  unread_count: number;
  sent_count: number;
  snippet: string;
  last_from: string | null;
  last_folder: "inbox" | "sent";
};

export type Draft = {
  id: string;
  thread_id: string | null;
  reply_to: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  created: number;
  updated: number;
  created_via: string | null;
};

export type Signature = { text: string; logo: boolean };

export type Folder = "inbox" | "sent" | "archived" | "all";

export type SendInput = {
  to?: string[] | string;
  cc?: string[] | string;
  bcc?: string[] | string;
  subject?: string;
  text: string;
  replyTo?: string;
  replyAll?: boolean;
  via?: string;
};

export class MailError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function call<T>(path: string, init?: RequestInit): Promise<T> {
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

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });
const patch = (body: unknown): RequestInit => ({ method: "PATCH", body: JSON.stringify(body) });
// An empty id would address the collection instead of an item: refuse it as not found.
const id = (s: string) => {
  if (!s) throw new MailError("not found", 404);
  return encodeURIComponent(s);
};

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "" && v !== false) u.set(k, String(v === true ? 1 : v));
  const s = u.toString();
  return s ? `?${s}` : "";
}

export const mail = {
  threads: (o: { folder?: Folder; unread?: boolean; label?: string; q?: string; limit?: number; offset?: number } = {}) =>
    call<{ threads: Thread[]; next_offset: number | null }>(`/threads${qs(o)}`),
  thread: async (threadId: string) => {
    try {
      return await call<{ thread: Thread; messages: Message[] }>(`/threads/${id(threadId)}`);
    } catch (e) {
      if (e instanceof MailError && e.status === 404) return null;
      throw e;
    }
  },
  updateThread: (threadId: string, b: { archived?: boolean; read?: boolean; add_labels?: string[]; remove_labels?: string[] }) =>
    call<{ thread: Thread }>(`/threads/${id(threadId)}`, patch(b)),
  messages: (o: { folder?: "inbox" | "sent"; q?: string; from?: string; to?: string; after?: number; before?: number; limit?: number; offset?: number } = {}) =>
    call<{ messages: MessageSummary[]; next_offset: number | null }>(`/messages${qs(o)}`),
  message: async (messageId: string) => {
    try {
      return (await call<{ message: Message }>(`/messages/${id(messageId)}`)).message;
    } catch (e) {
      if (e instanceof MailError && e.status === 404) return null;
      throw e;
    }
  },
  markMessage: (messageId: string, read: boolean) => call(`/messages/${id(messageId)}`, patch({ read })),
  deleteMessage: (messageId: string) => call<{ ok: true; thread_id: string | null }>(`/messages/${id(messageId)}`, { method: "DELETE" }),
  send: (input: SendInput) => call<{ ok: true; id: string; thread_id: string; message_id: string | null }>(`/send`, post(input)),
  drafts: (o: { limit?: number; offset?: number } = {}) => call<{ drafts: Draft[]; next_offset: number | null }>(`/drafts${qs(o)}`),
  draft: async (draftId: string) => {
    try {
      return (await call<{ draft: Draft }>(`/drafts/${id(draftId)}`)).draft;
    } catch (e) {
      if (e instanceof MailError && e.status === 404) return null;
      throw e;
    }
  },
  createDraft: (input: Partial<SendInput>) => call<{ draft: Draft }>(`/drafts`, post(input)).then((r) => r.draft),
  updateDraft: (draftId: string, input: Partial<SendInput>) => call<{ draft: Draft }>(`/drafts/${id(draftId)}`, patch(input)).then((r) => r.draft),
  deleteDraft: (draftId: string) => call(`/drafts/${id(draftId)}`, { method: "DELETE" }),
  sendDraft: (draftId: string, via?: string) =>
    call<{ ok: true; id: string; thread_id: string; message_id: string | null }>(`/drafts/${id(draftId)}/send`, post({ via })),
  labels: () => call<{ labels: string[] }>(`/labels`).then((r) => r.labels),
  signature: () => call<{ signature: Signature; suggested: Signature }>(`/signature`),
  saveSignature: (sig: Signature) => call(`/signature`, { method: "PUT", body: JSON.stringify(sig) }),
};

/* OAuth records (the protocol is lib/oauth.ts) */

export type OAuthClient = { id: string; name: string | null; redirect_uris: string[]; created: number };
export type Grant = { id: string; client_id: string; client_name: string | null; scope: string | null; created: number; last_used: number | null; redirect_uris: string[] };
export type TokenInfo = { grant_id: string; client_id: string; client_name: string | null; scope: string | null; expires: number };

async function maybe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof MailError && e.status === 404) return null;
    throw e;
  }
}

export const oauthStore = {
  addClient: (c: { id: string; name: string | null; redirect_uris: string[] }) => call(`/oauth/clients`, post(c)),
  client: (clientId: string) => maybe(call<{ client: OAuthClient }>(`/oauth/clients/${id(clientId)}`).then((r) => r.client)),
  addCode: (c: { hash: string; client_id: string; redirect_uri: string; challenge: string; scope: string | null; resource: string | null; expires: number }) =>
    call(`/oauth/codes`, post(c)),
  consumeCode: (hash: string) =>
    maybe(call<{ code: { client_id: string; redirect_uri: string; challenge: string; scope: string | null; resource: string | null } }>(`/oauth/codes/consume`, post({ hash })).then((r) => r.code)),
  addGrant: (g: { id: string; client_id: string; scope: string | null }) => call(`/oauth/grants`, post(g)),
  grants: () => call<{ grants: Grant[] }>(`/oauth/grants`).then((r) => r.grants),
  revokeGrant: (grantId: string) => call(`/oauth/grants/${id(grantId)}`, { method: "DELETE" }),
  addToken: (t: { hash: string; grant_id: string; kind: "access" | "refresh"; expires: number }) => call(`/oauth/tokens`, post(t)),
  checkToken: (hash: string, kind: "access" | "refresh") =>
    maybe(call<{ token: TokenInfo }>(`/oauth/tokens/check`, post({ hash, kind })).then((r) => r.token)),
  deleteToken: (hash: string) => maybe(call<{ token: { grant_id: string; kind: string } }>(`/oauth/tokens/delete`, post({ hash })).then((r) => r.token)),
};
