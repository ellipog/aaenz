import { redirect } from "next/navigation";
import { isAdmin, safeNext } from "@/lib/admin/auth";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next) ?? "";
  if (await isAdmin()) redirect(next || "/admin");
  return (
    <main className="mx-auto mt-[18vh] max-w-[360px]">
      <h1 className="mincho m-0 text-[28px] leading-none">管理</h1>
      <p className="mono mt-3 text-faint">ADMIN</p>
      <LoginForm next={next} />
    </main>
  );
}
