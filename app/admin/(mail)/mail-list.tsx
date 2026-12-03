import Link from "next/link";
import type { MailSummary } from "@/lib/admin/mail";
import { when } from "../ui";

export default function MailList({ messages, folder }: { messages: MailSummary[]; folder: "inbox" | "sent" }) {
  if (messages.length === 0) return <p className="mono text-faint">EMPTY</p>;
  return (
    <ul className="m-0 list-none p-0">
      {messages.map((m) => {
        const who = folder === "sent" ? `→ ${m.to_addr ?? ""}` : m.from_name || m.from_addr || "";
        return (
          <li className="border-b border-line" key={m.id}>
            <Link className="grid grid-cols-[1fr_auto] gap-x-4 px-1 py-3 no-underline hover:bg-bone/5" href={`/admin/m/${m.id}`}>
              <span className={`truncate ${m.unread ? "text-bone" : "text-dim"}`}>
                {m.unread ? <span className="text-red">● </span> : null}
                {who}
              </span>
              <span className="mono text-faint">{when(m.date)}</span>
              <span className={`col-span-2 truncate ${m.unread ? "text-bone" : "text-dim"}`}>
                {m.subject || "(no subject)"}
                <span className="text-faint"> — {m.preview}</span>
              </span>
              {m.error && <span className="mono col-span-2 text-red">{m.error}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
