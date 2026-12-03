import Link from "next/link";
import type { Thread } from "@/lib/admin/mail";
import { when } from "../ui";

/** Conversations, newest activity first: who, subject, the last thing said, and how much is unread. */
export default function ThreadList({ threads, base, q, nextOffset }: { threads: Thread[]; base: string; q?: string; nextOffset: number | null }) {
  return (
    <>
      <form action={base} className="mb-4" method="get">
        <input
          className="w-full rounded-none border-b border-line bg-transparent px-1 py-2 font-mono text-[13px] text-bone placeholder:text-faint outline-none focus:border-red"
          defaultValue={q}
          name="q"
          placeholder="search"
        />
      </form>
      {threads.length === 0 ? (
        <p className="mono text-faint">EMPTY</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {threads.map((t) => {
            const unread = t.unread_count > 0;
            const people = t.participants.length ? t.participants.join(", ") : "hi@aaen.studio";
            return (
              <li className="border-b border-line" key={t.id}>
                <Link className="grid grid-cols-[1fr_auto] gap-x-4 px-1 py-3 no-underline hover:bg-bone/5" href={`/admin/t/${t.id}`}>
                  <span className={`truncate ${unread ? "text-bone" : "text-dim"}`}>
                    {unread ? <span className="text-red">● </span> : null}
                    {people}
                    {t.message_count > 1 && <span className="text-faint"> ・ {t.message_count}</span>}
                  </span>
                  <span className="mono text-faint">{when(t.last_date)}</span>
                  <span className={`col-span-2 truncate ${unread ? "text-bone" : "text-dim"}`}>
                    {t.labels.map((l) => (
                      <span className="mono mr-2 border border-line px-1.5 text-faint" key={l}>
                        {l.toUpperCase()}
                      </span>
                    ))}
                    {t.subject || "(no subject)"}
                    <span className="text-faint">
                      {" — "}
                      {t.last_folder === "sent" ? "you: " : ""}
                      {t.snippet}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {nextOffset !== null && (
        <Link className="mono mt-4 inline-block text-dim no-underline hover:text-red" href={`${base}?${new URLSearchParams({ ...(q ? { q } : {}), offset: String(nextOffset) })}`}>
          OLDER →
        </Link>
      )}
    </>
  );
}
