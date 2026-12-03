import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/admin", "INBOX"],
  ["/admin/sent", "SENT"],
  ["/admin/drafts", "DRAFTS"],
  ["/admin/archive", "ARCHIVE"],
  ["/admin/compose", "COMPOSE"],
  ["/admin/signature", "SIGNATURE"],
  ["/admin/apps", "APPS"],
] as const;

export default async function MailLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-4">
        <Link className="mincho text-[22px] leading-none no-underline" href="/admin">
          管理
        </Link>
        <nav className="mono flex flex-wrap items-center gap-x-5 gap-y-2 text-dim">
          {NAV.map(([href, label]) => (
            <Link className="no-underline hover:text-red" href={href} key={href}>
              {label}
            </Link>
          ))}
          <form action={logout}>
            <button className="mono text-faint hover:text-red" type="submit">
              SIGN OUT
            </button>
          </form>
        </nav>
      </header>
      <main className="mt-8">{children}</main>
    </>
  );
}
