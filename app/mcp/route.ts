import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildServer } from "@/lib/mcp/server";
import { CORS, preflight, SCOPE, unauthorized, verifyBearer } from "@/lib/oauth";

/*
 * Streamable HTTP, stateless: every request carries its OAuth token and gets a fresh server, so the two
 * deploy slots never need to share sessions. Answers are plain JSON (no SSE stream to keep open).
 */

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

async function handle(req: Request): Promise<Response> {
  const auth = await verifyBearer(req);
  if (!auth) return unauthorized();

  const server = buildServer(auth);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const res = await transport.handleRequest(req, {
    authInfo: { token: "", clientId: auth.client_id, scopes: [SCOPE], expiresAt: Math.floor(auth.expires / 1000) },
  });
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
