import type { Env } from "./index";

/*
 * Storage for the OAuth server aaen.studio runs in front of /mcp. The protocol lives in the site
 * (lib/oauth.ts); this keeps its records: registered clients, one-time codes, grants (a connected app,
 * revocable from /admin) and token hashes. Tokens themselves are never stored, only their SHA-256.
 */

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

const notFound = () => json({ error: "not found" }, 404);

export async function oauthRoute(req: Request, env: Env, p: string[]): Promise<Response> {
  const m = req.method;
  const b = m === "POST" ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
  const now = Date.now();

  if (p[0] === "clients") {
    if (m === "POST" && p.length === 1) {
      await env.DB.prepare(`INSERT INTO oauth_clients (id, name, redirect_uris, created) VALUES (?, ?, ?, ?)`)
        .bind(String(b.id), b.name ? String(b.name).slice(0, 120) : null, JSON.stringify(b.redirect_uris ?? []), now)
        .run();
      return json({ ok: true });
    }
    if (m === "GET" && p.length === 2) {
      const r = await env.DB.prepare(`SELECT * FROM oauth_clients WHERE id = ?`).bind(p[1]).first<Record<string, unknown>>();
      if (!r) return notFound();
      return json({ client: { ...r, redirect_uris: JSON.parse(String(r.redirect_uris)) } });
    }
  }

  if (p[0] === "codes") {
    if (m === "POST" && p.length === 1) {
      await env.DB.prepare(
        `INSERT INTO oauth_codes (hash, client_id, redirect_uri, challenge, scope, resource, expires) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(String(b.hash), String(b.client_id), String(b.redirect_uri), String(b.challenge), b.scope ?? null,
          b.resource ?? null, Number(b.expires))
        .run();
      return json({ ok: true });
    }
    // One use only: the update that marks it used is what hands it out.
    if (m === "POST" && p[1] === "consume") {
      const r = await env.DB.prepare(
        `UPDATE oauth_codes SET used = 1 WHERE hash = ? AND used = 0 AND expires > ? RETURNING *`,
      )
        .bind(String(b.hash), now)
        .first();
      await env.DB.prepare(`DELETE FROM oauth_codes WHERE expires < ?`).bind(now - 3600_000).run();
      return r ? json({ code: r }) : notFound();
    }
  }

  if (p[0] === "grants") {
    if (m === "POST" && p.length === 1) {
      await env.DB.prepare(`INSERT INTO oauth_grants (id, client_id, scope, created, last_used) VALUES (?, ?, ?, ?, ?)`)
        .bind(String(b.id), String(b.client_id), b.scope ?? null, now, now)
        .run();
      return json({ ok: true });
    }
    if (m === "GET" && p.length === 1) {
      const { results } = await env.DB.prepare(
        `SELECT g.id, g.client_id, g.scope, g.created, g.last_used, c.name AS client_name, c.redirect_uris
         FROM oauth_grants g LEFT JOIN oauth_clients c ON c.id = g.client_id
         WHERE g.revoked = 0 ORDER BY coalesce(g.last_used, g.created) DESC`,
      ).all<Record<string, unknown>>();
      return json({ grants: results.map((r) => ({ ...r, redirect_uris: JSON.parse(String(r.redirect_uris ?? "[]")) })) });
    }
    if (m === "DELETE" && p.length === 2) {
      await env.DB.batch([
        env.DB.prepare(`UPDATE oauth_grants SET revoked = 1 WHERE id = ?`).bind(p[1]),
        env.DB.prepare(`DELETE FROM oauth_tokens WHERE grant_id = ?`).bind(p[1]),
      ]);
      return json({ ok: true });
    }
  }

  if (p[0] === "tokens") {
    if (m === "POST" && p.length === 1) {
      await env.DB.prepare(`INSERT INTO oauth_tokens (hash, grant_id, kind, expires) VALUES (?, ?, ?, ?)`)
        .bind(String(b.hash), String(b.grant_id), String(b.kind), Number(b.expires))
        .run();
      await env.DB.prepare(`DELETE FROM oauth_tokens WHERE expires < ?`).bind(now).run();
      return json({ ok: true });
    }
    // A live token of the kind asked for, on a grant that hasn't been revoked.
    if (m === "POST" && p[1] === "check") {
      const r = await env.DB.prepare(
        `SELECT t.grant_id, t.expires, g.client_id, g.scope, c.name AS client_name
         FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id LEFT JOIN oauth_clients c ON c.id = g.client_id
         WHERE t.hash = ? AND t.kind = ? AND t.expires > ? AND g.revoked = 0`,
      )
        .bind(String(b.hash), String(b.kind), now)
        .first<Record<string, unknown>>();
      if (!r) return notFound();
      await env.DB.prepare(`UPDATE oauth_grants SET last_used = ? WHERE id = ? AND (last_used IS NULL OR last_used < ?)`)
        .bind(now, r.grant_id, now - 60_000)
        .run();
      return json({ token: r });
    }
    if (m === "POST" && p[1] === "delete") {
      const r = await env.DB.prepare(`DELETE FROM oauth_tokens WHERE hash = ? RETURNING grant_id, kind`)
        .bind(String(b.hash))
        .first<{ grant_id: string; kind: string }>();
      return r ? json({ token: r }) : notFound();
    }
  }

  return notFound();
}
