import { notFound } from "next/navigation";
import { getThread, updateThread, type Message } from "@/lib/admin/mail";
import { splitQuoted } from "@/mail-worker/src/text";
import { removeMessage, threadAction } from "../../../actions";
import { when } from "../../../ui";
import MailFrame from "../../mail-frame";
import ReplyForm from "./reply-form";

const small = "mono border border-line px-3 py-1.5 text-dim transition-colors hover:border-red hover:text-red";

function TextBody({ text }: { text: string }) {
  const { main, quoted } = splitQuoted(text);
  return (
    <>
      <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[13px] text-bone">{main}</pre>
      {quoted && (
        <details className="mt-3">
          <summary className="mono inline-block cursor-pointer list-none border border-line px-2 text-faint">···</summary>
          <pre className="m-0 mt-2 whitespace-pre-wrap break-words font-mono text-[12px] text-faint">{quoted}</pre>
        </details>
      )}
    </>
  );
}

function MessageCard({ m, open }: { m: Message; open: boolean }) {
  const who = m.folder === "sent" ? "hi@aaen.studio" : m.from_name ? `${m.from_name} <${m.from_addr}>` : m.from_addr;
  return (
    <article className="border-t border-line py-6" id={`m-${m.id}`}>
      <header className="grid grid-cols-[1fr_auto] gap-x-4">
        <span className={m.folder === "sent" ? "text-dim" : "text-bone"}>
          {who}
          {m.sent_via && m.sent_via !== "admin" && <span className="mono ml-2 border border-line px-1.5 text-faint">VIA {m.sent_via.toUpperCase()}</span>}
        </span>
        <span className="mono text-faint">{when(m.date)}</span>
        <span className="col-span-2 break-all text-faint">
          to {m.to_addr}
          {m.cc ? ` ・ cc ${m.cc}` : ""}
          {m.bcc ? ` ・ bcc ${m.bcc}` : ""}
        </span>
      </header>
      {m.error && <p className="mono mt-2 text-red">{m.error}</p>}
      <details className="group mt-4" open={open}>
        <summary className="mono cursor-pointer list-none text-faint group-open:hidden">{(m.text ?? "").slice(0, 140) || "…"}</summary>
        {m.html ? <MailFrame html={m.html} /> : <TextBody text={m.text ?? ""} />}
        {m.attachments.length > 0 && (
          <div className="mt-4">
            <p className="mono m-0 text-faint">ATTACHMENTS ・ IN GMAIL</p>
            <ul className="m-0 mt-1 list-none p-0 text-dim">
              {m.attachments.map((a, i) => (
                <li key={i}>
                  {a.filename || "(unnamed)"} <span className="text-faint">{a.mimeType} ・ {Math.ceil(a.size / 1024)} KB</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <form action={removeMessage} className="mt-4">
          <input name="id" type="hidden" value={m.id} />
          <button className="mono text-faint hover:text-red" type="submit">
            DELETE MESSAGE
          </button>
        </form>
      </details>
    </article>
  );
}

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getThread(id);
  if (!data) notFound();
  const { thread: t, messages } = data;
  if (t.unread_count > 0) await updateThread(id, { read: true });

  // The reply answers the newest mail from someone else, or else the newest of ours.
  const target = [...messages].reverse().find((m) => m.folder === "inbox") ?? messages[messages.length - 1];
  const others = new Set(t.participants);
  const lastUnread = messages.findIndex((m) => m.unread);

  return (
    <>
      <h1 className="m-0 text-[18px] leading-snug text-bone">{t.subject || "(no subject)"}</h1>
      <p className="mt-1 break-all text-faint">{t.participants.join(", ")}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {t.labels.map((l) => (
          <form action={threadAction} key={l}>
            <input name="id" type="hidden" value={t.id} />
            <input name="label" type="hidden" value={l} />
            <button className={small} name="action" title="remove label" type="submit" value="unlabel">
              {l.toUpperCase()} ×
            </button>
          </form>
        ))}
        <form action={threadAction} className="flex items-center gap-2">
          <input name="id" type="hidden" value={t.id} />
          <input className="w-24 border-b border-line bg-transparent px-1 py-1 font-mono text-[12px] text-bone placeholder:text-faint outline-none focus:border-red" name="label" placeholder="label" />
          <button className={small} name="action" type="submit" value="label">
            +
          </button>
          <button className={small} name="action" type="submit" value={t.archived ? "unarchive" : "archive"}>
            {t.archived ? "UNARCHIVE" : "ARCHIVE"}
          </button>
          <button className={small} name="action" type="submit" value="unread">
            UNREAD
          </button>
        </form>
      </div>

      <div className="mt-6">
        {messages.map((m, i) => (
          <MessageCard key={m.id} m={m} open={i === messages.length - 1 || (lastUnread >= 0 && i >= lastUnread)} />
        ))}
      </div>

      {target && (
        <div className="border-t border-line pt-6">
          <ReplyForm canReplyAll={others.size > 1} replyTo={target.id} threadId={t.id} />
        </div>
      )}
    </>
  );
}
