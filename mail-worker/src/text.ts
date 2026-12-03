/*
 * Plain-text helpers shared by the worker and the site (/admin and the MCP import this file).
 * No runtime-specific APIs here.
 */

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", reg: "®", trade: "™", middot: "·", bull: "•",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Readable text from mail HTML: blocks become lines, links keep their address, everything else is dropped. */
export function htmlToText(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(head|style|script|title)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote|section|article|header|footer)>/gi, "\n")
    .replace(/<(p|h[1-6]|blockquote|table)[^>]*>/gi, "\n")
    .replace(/<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
      const label = inner.replace(/<[^>]+>/g, "").trim();
      if (!label) return "";
      if (/^mailto:/i.test(href) || label === href || href.startsWith("#")) return label;
      return `${label} (${href})`;
    })
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const QUOTE_HEAD = [
  /^(on|den|am|le|el|op|il)\b.{3,200}\b(wrote|skrev|schrieb|a écrit|escribió|schreef|ha scritto):?\s*$/i,
  /^-{2,}\s*(original message|opprinnelig melding|ursprüngliche nachricht|forwarded message)\s*-{2,}$/i,
  /^_{10,}$/,
];

/** Splits a plain-text body into what was written now and the quoted earlier mail below it. */
export function splitQuoted(text: string): { main: string; quoted: string } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    const joined = i + 1 < lines.length ? `${l} ${lines[i + 1].trim()}` : l;
    if (QUOTE_HEAD.some((r) => r.test(l))) return cut(lines, i);
    // "On …, Name <a@b>" wrapped onto two lines before "wrote:"
    if (/^(on|den|am|le)\b/i.test(l) && QUOTE_HEAD[0].test(joined)) return cut(lines, i);
    // a run of "> " lines to the end
    if (l.startsWith(">") && lines.slice(i).every((x) => x.trim() === "" || x.trim().startsWith(">"))) return cut(lines, i);
  }
  return { main: text.trim(), quoted: "" };
}

function cut(lines: string[], i: number) {
  return { main: lines.slice(0, i).join("\n").trim(), quoted: lines.slice(i).join("\n").trim() };
}

/** The subject with reply and forward prefixes stripped, lowercased: what a conversation is known by. */
export function subjectKey(subject: string | null | undefined): string {
  let s = (subject ?? "").trim();
  const prefix = /^\s*(re|fwd?|fw|sv|vs|aw|wg|tr|antw|odp|ref)\s*(\[\d+\]|\(\d+\))?\s*:\s*/i;
  while (prefix.test(s)) s = s.replace(prefix, "");
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

/** "Re: <subject>" unless it already is a reply. */
export function replySubject(subject: string | null | undefined): string {
  const s = (subject ?? "").trim();
  return /^re\s*:/i.test(s) ? s : `Re: ${s}`;
}

const ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** Addresses from a list given as an array or a comma/semicolon string; "Name <a@b>" keeps a@b. */
export function addressList(v: unknown): string[] {
  const parts = Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[,;]/) : [];
  const out: string[] = [];
  for (const p of parts) {
    const a = (p.match(/<([^>]+)>/)?.[1] ?? p).trim();
    if (a && !out.some((x) => x.toLowerCase() === a.toLowerCase())) out.push(a);
  }
  return out;
}

export function isAddress(a: string): boolean {
  return ADDRESS.test(a);
}
