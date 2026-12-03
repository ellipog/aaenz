"use client";

import { useActionState } from "react";
import { send } from "../../actions";
import { button, field } from "../../ui";

type Initial = { to: string; subject: string; text: string; replyTo: string };

export default function ComposeForm({ initial }: { initial: Initial }) {
  const [error, action, pending] = useActionState(send, null);
  return (
    <form action={action} className="grid gap-6">
      <input name="replyTo" type="hidden" value={initial.replyTo} />
      <label className="block">
        <span className="mono text-faint">TO</span>
        <input className={field} defaultValue={initial.to} name="to" placeholder="name@example.com, other@example.com" required />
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
      <div>
        <button className={button} disabled={pending} type="submit">
          {pending ? "SENDING…" : "SEND"}
        </button>
      </div>
    </form>
  );
}
