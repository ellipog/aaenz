"use server";

import { redirect } from "next/navigation";
import { checkPassword, endSession, requireAdmin, startSession } from "@/lib/admin/auth";
import { deleteMail, MailError, saveSignature, sendMail } from "@/lib/admin/mail";

export async function signature(_: string | null, form: FormData): Promise<string | null> {
  await requireAdmin();
  try {
    await saveSignature({ text: String(form.get("text") ?? ""), logo: form.get("logo") === "on" });
  } catch (e) {
    return e instanceof MailError ? e.message : "Saving failed.";
  }
  return "Saved.";
}

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const result = checkPassword(String(form.get("password") ?? ""));
  if (result === "locked") return "Too many tries. Wait 15 minutes.";
  if (result === "wrong") return "Wrong password.";
  await startSession();
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}

export async function send(_: string | null, form: FormData): Promise<string | null> {
  await requireAdmin();
  const replyTo = String(form.get("replyTo") ?? "") || undefined;
  try {
    await sendMail({
      to: String(form.get("to") ?? ""),
      subject: String(form.get("subject") ?? ""),
      text: String(form.get("text") ?? ""),
      replyTo,
    });
  } catch (e) {
    return e instanceof MailError ? e.message : "Sending failed.";
  }
  redirect("/admin/sent");
}

export async function remove(form: FormData): Promise<void> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const folder = form.get("folder") === "sent" ? "sent" : "inbox";
  if (id) await deleteMail(id);
  redirect(folder === "sent" ? "/admin/sent" : "/admin");
}
