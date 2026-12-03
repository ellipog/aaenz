import { oauthError, preflight, registerClient } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return oauthError("invalid_client_metadata", "expected a JSON object");
  return registerClient(body as Record<string, unknown>);
}
