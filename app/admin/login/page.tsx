import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto mt-[18vh] max-w-[360px]">
      <h1 className="mincho m-0 text-[28px] leading-none">管理</h1>
      <p className="mono mt-3 text-faint">ADMIN</p>
      <LoginForm />
    </main>
  );
}
