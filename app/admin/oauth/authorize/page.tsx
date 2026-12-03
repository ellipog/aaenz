import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { checkAuthorize, type AuthorizeRequest } from "@/lib/oauth";
import { button } from "../../ui";
import { decide } from "./actions";

export const dynamic = "force-dynamic";

const FIELDS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

export default async function Authorize({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const r = Object.fromEntries(FIELDS.map((k) => [k, sp[k]]).filter(([, v]) => v)) as Partial<AuthorizeRequest>;
  await requireAdmin(`/admin/oauth/authorize?${new URLSearchParams(r as Record<string, string>)}`);

  const check = await checkAuthorize(r);
  if ("redirect" in check) redirect(check.redirect!);
  if ("fatal" in check) {
    return (
      <main className="mx-auto mt-[18vh] max-w-[420px]">
        <h1 className="mincho m-0 text-[28px] leading-none">接続</h1>
        <p className="mono mt-6 text-red">{check.fatal}</p>
      </main>
    );
  }

  const name = check.client.name || "An app";
  const host = (() => {
    try {
      return new URL(r.redirect_uri!).host || r.redirect_uri;
    } catch {
      return r.redirect_uri;
    }
  })();

  return (
    <main className="mx-auto mt-[18vh] max-w-[420px]">
      <h1 className="mincho m-0 text-[28px] leading-none">接続</h1>
      <p className="mt-8 text-bone">
        {name} wants to read, draft and send mail as hi@aaen.studio.
      </p>
      <p className="mono mt-2 break-all text-faint">RETURNS TO {host}</p>
      <form action={decide} className="mt-8 flex gap-3">
        {FIELDS.map((k) => (r[k] ? <input key={k} name={k} type="hidden" value={r[k]} /> : null))}
        <button className={button} name="decision" type="submit" value="approve">
          APPROVE
        </button>
        <button className={button} name="decision" type="submit" value="deny">
          DENY
        </button>
      </form>
    </main>
  );
}
