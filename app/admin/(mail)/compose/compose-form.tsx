"use client";

import Link from "next/link";
import { useActionState } from "react";
import { compose } from "../../actions";
import { button, field } from "../../ui";

type Initial = { draftId: string; to: string; cc: string; subject: string; text: string; threadId: string | null };

export default function ComposeForm({ initial }: { initial: Initial }) {
  const [error, action, pending] = useActionState(compose, null);
  return (
    <form action={action} className="grid gap-6">
      <input name="draftId" type="hidden" value={initial.draftId} />
      {initial.threadId && (
        <Link className="mono text-dim no-underline hover:text-red" href={`/admin/t/${initial.threadId}`}>
          IN CONVERSATION →
        </Link>
      )}
      <label className="block">
        <span className="mono text-faint">TO</span>
        <input className={field} defaultValue={initial.to} name="to" placeholder="name@example.com, other@example.com" required />
      </label>
      <label className="block">
        <span className="mono text-faint">CC</span>
        <input className={field} defaultValue={initial.cc} name="cc" />
      </label>
      <label className="block">
        <span className="mono text-faint">SUBJECT</span>
        <input className={field} defaultValue={initial.subject} name="subject" required />
      </label>
      <label className="block">
        <span className="mono text-faint">MESSAGE</span>
        <textarea autoFocus className={`${field} min-h-[320px] resize-y`} defaultValue={initial.text} name="text" required />
      </label>
      {error && <p className="mono m-0 text-red">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className={button} disabled={pending} name="intent" type="submit" value="send">
          {pending ? "…" : "SEND"}
        </button>
        <button className={button} disabled={pending} formNoValidate name="intent" type="submit" value="save">
          SAVE DRAFT
        </button>
        {initial.draftId && (
          <button className={button} disabled={pending} formNoValidate name="intent" type="submit" value="delete">
            DELETE DRAFT
          </button>
        )}
      </div>
    </form>
  );
}
