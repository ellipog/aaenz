"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { checkAuthorize, ISSUER, issueCode, type AuthorizeRequest } from "@/lib/oauth";

export async function decide(form: FormData): Promise<void> {
  const r = Object.fromEntries(
    ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope", "resource"]
      .map((k) => [k, form.get(k)])
      .filter(([, v]) => typeof v === "string" && v),
  ) as AuthorizeRequest;
  await requireAdmin(`/admin/oauth/authorize?${new URLSearchParams(r as unknown as Record<string, string>)}`);

  // Everything is checked again: the form is only a carrier.
  const check = await checkAuthorize(r);
  if ("redirect" in check) redirect(check.redirect!);
  if ("fatal" in check) redirect("/admin/apps");

  if (form.get("decision") !== "approve") {
    const u = new URL(r.redirect_uri);
    u.searchParams.set("error", "access_denied");
    if (r.state) u.searchParams.set("state", r.state);
    u.searchParams.set("iss", ISSUER);
    redirect(u.toString());
  }
  redirect(await issueCode(r));
}
