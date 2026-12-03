import { preflight, tokenEndpoint } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;
export const POST = tokenEndpoint;
