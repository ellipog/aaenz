import { notFound, redirect } from "next/navigation";
import { getDraft, getMail } from "@/lib/admin/mail";
import ComposeForm from "./compose-form";

export default async function Compose({ searchParams }: { searchParams: Promise<{ reply?: string; draft?: string }> }) {
  const { reply, draft: draftId } = await searchParams;

  // Replies are written inside their conversation.
  if (reply) {
    const m = await getMail(reply);
    if (m?.thread_id) redirect(`/admin/t/${m.thread_id}`);
  }

  const draft = draftId ? await getDraft(draftId) : null;
  if (draftId && !draft) notFound();

  const initial = draft
    ? { draftId: draft.id, to: draft.to.join(", "), cc: draft.cc.join(", "), subject: draft.subject, text: draft.text, via: draft.created_via, threadId: draft.thread_id }
    : { draftId: "", to: "", cc: "", subject: "", text: "", via: null, threadId: null };

  return (
    <>
      <h1 className="mono m-0 mb-2 text-dim">
        {draft ? "DRAFT" : "COMPOSE"} ・ FROM HI@AAEN.STUDIO
        {draft?.created_via && draft.created_via !== "admin" ? ` ・ BY ${draft.created_via.toUpperCase()}` : ""}
      </h1>
      <ComposeForm initial={initial} />
    </>
  );
}
