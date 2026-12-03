"use client";

import { useActionState } from "react";
import { reply } from "../../../actions";
import { button, field } from "../../../ui";

export default function ReplyForm({ threadId, replyTo, canReplyAll }: { threadId: string; replyTo: string; canReplyAll: boolean }) {
  const [error, action, pending] = useActionState(reply, null);
  return (
    <form action={action} className="grid gap-4">
      <input name="threadId" type="hidden" value={threadId} />
      <input name="replyTo" type="hidden" value={replyTo} />
      <textarea className={`${field} min-h-[180px] resize-y`} name="text" placeholder="reply" required />
      {error && <p className="mono m-0 text-red">{error}</p>}
      <div className="flex flex-wrap items-center gap-5">
        <button className={button} disabled={pending} type="submit">
          {pending ? "SENDING…" : "REPLY"}
        </button>
        {canReplyAll && (
          <label className="mono flex items-center gap-2 text-dim">
            <input className="accent-red" name="replyAll" type="checkbox" />
            ALL
          </label>
        )}
      </div>
    </form>
  );
}
