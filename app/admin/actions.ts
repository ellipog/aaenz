"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { checkPassword, endSession, requireAdmin, safeNext, startSession } from "@/lib/admin/auth";
import {
  createDraft,
  deleteDraft,
  deleteMail,
  MailError,
  revokeGrant,
  saveSignature,
  sendDraft,
  sendMail,
  updateDraft,
  updateThread,
} from "@/lib/admin/mail";

const failed = (e: unknown, fallback: string) => (e instanceof MailError ? e.message : fallback);
const str = (form: FormData, k: string) => String(form.get(k) ?? "");

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const result = checkPassword(str(form, "password"));
  if (result === "locked") return "Too many tries. Wait 15 minutes.";
  if (result === "wrong") return "Wrong password.";
  await startSession();
  redirect(safeNext(str(form, "next")) ?? "/admin");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}

export async function signature(_: string | null, form: FormData): Promise<string | null> {
  await requireAdmin();
  try {
    await saveSignature({ text: str(form, "text"), logo: form.get("logo") === "on" });
  } catch (e) {
    return failed(e, "Saving failed.");
  }
  return "Saved.";
}

/** Compose: send a new mail, or save / send / delete the draft it was opened from. */
export async function compose(_: string | null, form: FormData): Promise<string | null> {
  await requireAdmin();
  const intent = str(form, "intent");
  const draftId = str(form, "draftId");
  const fields = { to: str(form, "to"), cc: str(form, "cc"), subject: str(form, "subject"), text: str(form, "text") };
  let threadId: string | null = null;
  try {
    if (intent === "delete") {
      if (draftId) await deleteDraft(draftId);
      redirect("/admin/drafts");
    }
    if (intent === "save") {
      if (draftId) await updateDraft(draftId, fields);
      else await createDraft(fields);
      revalidatePath("/admin/drafts");
      redirect("/admin/drafts");
    }
    if (draftId) {
      await updateDraft(draftId, fields);
      threadId = (await sendDraft(draftId)).thread_id;
    } else {
      threadId = (await sendMail(fields)).thread_id;
    }
  } catch (e) {
    unstable_rethrow(e); // the redirect() calls above
    return failed(e, "Sending failed.");
  }
  redirect(threadId ? `/admin/t/${threadId}` : "/admin/sent");
}

/** The reply box at the bottom of a conversation. */
export async function reply(_: string | null, form: FormData): Promise<string | null> {
  await requireAdmin();
  const threadId = str(form, "threadId");
  try {
    await sendMail({
      replyTo: str(form, "replyTo"),
      replyAll: form.get("replyAll") === "on",
      text: str(form, "text"),
    });
  } catch (e) {
    return failed(e, "Sending failed.");
  }
  revalidatePath(`/admin/t/${threadId}`);
  redirect(`/admin/t/${threadId}`);
}

export async function threadAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const action = str(form, "action");
  if (action === "archive") await updateThread(id, { archived: true });
  if (action === "unarchive") await updateThread(id, { archived: false });
  if (action === "unread") await updateThread(id, { read: false });
  if (action === "label") {
    const label = str(form, "label").trim();
    if (label) await updateThread(id, { add_labels: [label] });
  }
  if (action === "unlabel") await updateThread(id, { remove_labels: [str(form, "label")] });
  if (action === "archive" || action === "unread") redirect("/admin");
  revalidatePath(`/admin/t/${id}`);
  redirect(`/admin/t/${id}`);
}

export async function removeMessage(form: FormData): Promise<void> {
  await requireAdmin();
  const id = str(form, "id");
  const { thread_id } = await deleteMail(id);
  redirect(thread_id ? `/admin/t/${thread_id}` : "/admin");
}

export async function revokeApp(form: FormData): Promise<void> {
  await requireAdmin();
  await revokeGrant(str(form, "id"));
  revalidatePath("/admin/apps");
  redirect("/admin/apps");
}
