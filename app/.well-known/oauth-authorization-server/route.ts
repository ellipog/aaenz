import { authorizationServerMetadata, jsonResponse, preflight } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const GET = () => jsonResponse(authorizationServerMetadata());
export const OPTIONS = preflight;
