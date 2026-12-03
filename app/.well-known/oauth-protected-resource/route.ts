import { jsonResponse, preflight, protectedResourceMetadata } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const GET = () => jsonResponse(protectedResourceMetadata());
export const OPTIONS = preflight;
