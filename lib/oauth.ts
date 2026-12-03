import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { oauthStore, type TokenInfo } from "@/lib/mail/worker";

/*
 * OAuth 2.1 for /mcp, as the MCP authorization spec asks: protected-resource and authorization-server
 * metadata, dynamic client registration, authorization code with PKCE (S256 only), refresh tokens
 * that rotate. Approving a client happens at /admin/oauth/authorize behind the /admin sign-in. Every
 * authorization is a grant, listed under Connected apps in /admin and revocable there.
 *
 * Tokens are opaque random strings; the worker stores only their SHA-256.
 */

export const ISSUER = (process.env.OAUTH_ISSUER ?? "https://aaen.studio").replace(/\/$/, "");
export const RESOURCE = `${ISSUER}/mcp`;
export const SCOPE = "mail";
export const PRM_URL = `${ISSUER}/.well-known/oauth-protected-resource/mcp`;

const ACCESS_TTL = 3600 * 1000;
const REFRESH_TTL = 60 * 24 * 3600 * 1000;
const CODE_TTL = 5 * 60 * 1000;

export const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "www-authenticate, mcp-session-id, mcp-protocol-version",
  "access-control-max-age": "86400",
};

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

export function jsonResponse(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra },
  });
}

export const oauthError = (error: string, description: string, status = 400) =>
  jsonResponse({ error, error_description: description }, status);

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function token(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

export function protectedResourceMetadata() {
  return {
    resource: RESOURCE,
    authorization_servers: [ISSUER],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "hi@aaen.studio mail",
  };
}

export function authorizationServerMetadata() {
  return {
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/admin/oauth/authorize`,
    token_endpoint: `${ISSUER}/oauth/token`,
    registration_endpoint: `${ISSUER}/oauth/register`,
    revocation_endpoint: `${ISSUER}/oauth/revoke`,
    scopes_supported: [SCOPE],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  };
}

/** Where a client may be sent back to: https, http on loopback only, or an app's own private-use scheme. */
export function validRedirectUri(uri: string): boolean {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  return /^[a-z][a-z0-9+.-]*\.[a-z0-9+.-]+:$/.test(u.protocol); // e.g. com.example.app:
}

export async function registerClient(body: Record<string, unknown>) {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
  if (uris.length === 0 || uris.length > 10 || !uris.every(validRedirectUri)) {
    return oauthError("invalid_redirect_uri", "redirect_uris must be https, loopback http, or a private-use scheme");
  }
  const authMethod = body.token_endpoint_auth_method ?? "none";
  if (authMethod !== "none") return oauthError("invalid_client_metadata", "only public clients (token_endpoint_auth_method none) are supported");
  const name = typeof body.client_name === "string" && body.client_name.trim() ? body.client_name.trim().slice(0, 120) : null;
  const id = `mcp_${randomBytes(16).toString("hex")}`;
  await oauthStore.addClient({ id, name, redirect_uris: uris });
  return jsonResponse(
    {
      client_id: id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: name ?? undefined,
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    },
    201,
  );
}

export type AuthorizeRequest = {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  code_challenge: string;
  code_challenge_method: string;
  state?: string;
  scope?: string;
  resource?: string;
};

/**
 * Checks an authorization request. A bad client or redirect is shown to the person, never redirected to
 * (an open redirect otherwise); anything else wrong goes back to the client as an error.
 */
export async function checkAuthorize(r: Partial<AuthorizeRequest>) {
  if (!r.client_id) return { fatal: "No client_id." } as const;
  const client = await oauthStore.client(r.client_id);
  if (!client) return { fatal: "This app isn't registered. Connect it again from the app." } as const;
  if (!r.redirect_uri || !client.redirect_uris.includes(r.redirect_uri)) return { fatal: "The redirect address doesn't match the app's registration." } as const;
  const back = (error: string, description: string) => {
    const u = new URL(r.redirect_uri!);
    u.searchParams.set("error", error);
    u.searchParams.set("error_description", description);
    if (r.state) u.searchParams.set("state", r.state);
    u.searchParams.set("iss", ISSUER);
    return { redirect: u.toString() } as const;
  };
  if (r.response_type !== "code") return back("unsupported_response_type", "only response_type=code");
  if (!r.code_challenge || r.code_challenge_method !== "S256") return back("invalid_request", "PKCE with S256 is required");
  if (r.resource && r.resource.replace(/\/$/, "") !== RESOURCE) return back("invalid_target", `the only resource is ${RESOURCE}`);
  return { client } as const;
}

export async function issueCode(r: AuthorizeRequest): Promise<string> {
  const code = token("aaen_code");
  await oauthStore.addCode({
    hash: sha256(code),
    client_id: r.client_id,
    redirect_uri: r.redirect_uri,
    challenge: r.code_challenge,
    scope: SCOPE,
    resource: r.resource ?? RESOURCE,
    expires: Date.now() + CODE_TTL,
  });
  const u = new URL(r.redirect_uri);
  u.searchParams.set("code", code);
  if (r.state) u.searchParams.set("state", r.state);
  u.searchParams.set("iss", ISSUER);
  return u.toString();
}

async function issueTokens(grantId: string) {
  const access = token("aaen_at");
  const refresh = token("aaen_rt");
  const now = Date.now();
  await oauthStore.addToken({ hash: sha256(access), grant_id: grantId, kind: "access", expires: now + ACCESS_TTL });
  await oauthStore.addToken({ hash: sha256(refresh), grant_id: grantId, kind: "refresh", expires: now + REFRESH_TTL });
  return jsonResponse({ access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: SCOPE });
}

export async function tokenEndpoint(req: Request): Promise<Response> {
  const type = req.headers.get("content-type") ?? "";
  let p: Record<string, string>;
  if (type.includes("application/json")) {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    p = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, String(v)]));
  } else {
    p = Object.fromEntries(new URLSearchParams(await req.text()));
  }

  if (p.grant_type === "authorization_code") {
    if (!p.code || !p.code_verifier || !p.client_id || !p.redirect_uri) return oauthError("invalid_request", "code, code_verifier, client_id and redirect_uri are required");
    const code = await oauthStore.consumeCode(sha256(p.code));
    if (!code) return oauthError("invalid_grant", "the code is unknown, used or expired");
    if (code.client_id !== p.client_id || code.redirect_uri !== p.redirect_uri) return oauthError("invalid_grant", "the code was issued to another client or redirect");
    if (createHash("sha256").update(p.code_verifier).digest("base64url") !== code.challenge) return oauthError("invalid_grant", "PKCE verification failed");
    if (p.resource && p.resource.replace(/\/$/, "") !== RESOURCE) return oauthError("invalid_target", `the only resource is ${RESOURCE}`);
    const grantId = randomBytes(16).toString("hex");
    await oauthStore.addGrant({ id: grantId, client_id: code.client_id, scope: SCOPE });
    return issueTokens(grantId);
  }

  if (p.grant_type === "refresh_token") {
    if (!p.refresh_token) return oauthError("invalid_request", "refresh_token is required");
    const hash = sha256(p.refresh_token);
    const t = await oauthStore.checkToken(hash, "refresh");
    if (!t) return oauthError("invalid_grant", "the refresh token is unknown, expired or revoked");
    if (p.client_id && p.client_id !== t.client_id) return oauthError("invalid_grant", "the refresh token belongs to another client");
    await oauthStore.deleteToken(hash); // rotation: each refresh token works once
    return issueTokens(t.grant_id);
  }

  return oauthError("unsupported_grant_type", "authorization_code or refresh_token");
}

export async function revokeEndpoint(req: Request): Promise<Response> {
  const p = new URLSearchParams(await req.text());
  const t = p.get("token");
  if (t) {
    const gone = await oauthStore.deleteToken(sha256(t));
    if (gone?.kind === "refresh") await oauthStore.revokeGrant(gone.grant_id);
  }
  return new Response(null, { status: 200, headers: CORS });
}

/** The grant behind a request's bearer token, or null. */
export async function verifyBearer(req: Request): Promise<TokenInfo | null> {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!m) return null;
  return oauthStore.checkToken(sha256(m[1]), "access");
}

export function unauthorized(description = "sign in through OAuth"): Response {
  return jsonResponse({ error: "invalid_token", error_description: description }, 401, {
    "www-authenticate": `Bearer resource_metadata="${PRM_URL}", scope="${SCOPE}"`,
  });
}
