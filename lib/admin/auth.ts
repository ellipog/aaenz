import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/*
 * One admin, one password. ADMIN_PASSWORD_HASH is `scrypt:<salt hex>:<hash hex>` (scripts/admin-hash.ts
 * makes one); the session cookie is `<expiry ms>.<HMAC-SHA256 of it under ADMIN_SESSION_SECRET>`.
 * Changing ADMIN_SESSION_SECRET signs every session out. With either unset, nobody can sign in.
 */

const COOKIE = "aaen_admin";
const MAX_AGE_S = 30 * 24 * 3600;

// Failed sign-ins across the whole process: past 5 in 15 minutes, every attempt is refused until it cools.
const failures: number[] = [];
const WINDOW_MS = 15 * 60 * 1000;

function secret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(password: string): "ok" | "wrong" | "locked" {
  const now = Date.now();
  while (failures.length && failures[0] < now - WINDOW_MS) failures.shift();
  if (failures.length >= 5) return "locked";

  const stored = process.env.ADMIN_PASSWORD_HASH ?? "";
  const [kind, salt, hash] = stored.split(":");
  let ok = false;
  if (kind === "scrypt" && salt && hash && secret()) {
    const got = scryptSync(password, Buffer.from(salt, "hex"), 64).toString("hex");
    ok = safeEqual(got, hash);
  }
  if (!ok) failures.push(now);
  return ok ? "ok" : "wrong";
}

export async function startSession(): Promise<void> {
  const key = secret();
  if (!key) throw new Error("ADMIN_SESSION_SECRET is not set");
  const exp = String(Date.now() + MAX_AGE_S * 1000);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp, key)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: MAX_AGE_S,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}

export async function isAdmin(): Promise<boolean> {
  const key = secret();
  const value = (await cookies()).get(COOKIE)?.value;
  if (!key || !value) return false;
  const [exp, mac] = value.split(".");
  if (!exp || !mac || !safeEqual(mac, sign(exp, key))) return false;
  return Number(exp) > Date.now();
}

/** Every admin page and action calls this before touching mail. `next` is where sign-in returns to. */
export async function requireAdmin(next?: string): Promise<void> {
  if (await isAdmin()) return;
  redirect(next && safeNext(next) ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
}

/** Only paths inside /admin are places to return to after sign-in. */
export function safeNext(next: string | null | undefined): string | null {
  return next && /^\/admin(\/|$|\?)/.test(next) && !next.startsWith("//") ? next : null;
}
