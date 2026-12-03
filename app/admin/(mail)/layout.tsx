import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function MailLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-4">
        <Link className="mincho text-[22px] leading-none no-underline" href="/admin">
          管理
        </Link>
        <nav className="mono flex flex-wrap items-center gap-5 text-dim">
          <Link className="no-underline hover:text-red" href="/admin">
            INBOX
          </Link>
          <Link className="no-underline hover:text-red" href="/admin/sent">
            SENT
          </Link>
          <Link className="no-underline hover:text-red" href="/admin/compose">
            COMPOSE
          </Link>
          <Link className="no-underline hover:text-red" href="/admin/signature">
            SIGNATURE
          </Link>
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
