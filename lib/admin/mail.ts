import "server-only";
import { mail, oauthStore, type SendInput, type Signature } from "@/lib/mail/worker";
import { requireAdmin } from "./auth";

/*
 * /admin's door to the mail: every call checks the signed-in session first, so a page or action
 * can't reach mail without it even if a layout check were skipped.
 */

export { MailError } from "@/lib/mail/worker";
export type { Draft, Grant, Message, Signature, Thread } from "@/lib/mail/worker";

function guard<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  return async (...a: A): Promise<R> => {
    await requireAdmin();
    return fn(...a);
  };
}

export const listThreads = guard(mail.threads);
export const getThread = guard(mail.thread);
export const updateThread = guard(mail.updateThread);
export const getMail = guard(mail.message);
export const deleteMail = guard(mail.deleteMessage);
export const sendMail = guard((input: SendInput) => mail.send({ ...input, via: "admin" }));
export const listDrafts = guard(mail.drafts);
export const getDraft = guard(mail.draft);
export const createDraft = guard((input: Partial<SendInput>) => mail.createDraft({ ...input, via: "admin" }));
export const updateDraft = guard(mail.updateDraft);
export const deleteDraft = guard(mail.deleteDraft);
export const sendDraft = guard((draftId: string) => mail.sendDraft(draftId));
export const getSignature = guard(mail.signature);
export const saveSignature = guard((sig: Signature) => mail.saveSignature(sig));
export const listGrants = guard(oauthStore.grants);
export const revokeGrant = guard(oauthStore.revokeGrant);
