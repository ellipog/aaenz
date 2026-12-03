import Link from "next/link";
import { listDrafts } from "@/lib/admin/mail";
import { when } from "../../ui";

export default async function Drafts() {
  const { drafts } = await listDrafts({ limit: 100 });
  return (
    <>
      <h1 className="mono m-0 mb-4 text-dim">DRAFTS</h1>
      {drafts.length === 0 ? (
        <p className="mono text-faint">EMPTY</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {drafts.map((d) => (
            <li className="border-b border-line" key={d.id}>
              <Link className="grid grid-cols-[1fr_auto] gap-x-4 px-1 py-3 no-underline hover:bg-bone/5" href={`/admin/compose?draft=${d.id}`}>
                <span className="truncate text-bone">
                  → {d.to.join(", ") || "(no recipient)"}
                  {d.created_via && d.created_via !== "admin" && (
                    <span className="mono ml-2 border border-line px-1.5 text-faint">BY {d.created_via.toUpperCase()}</span>
                  )}
                </span>
                <span className="mono text-faint">{when(d.updated)}</span>
                <span className="col-span-2 truncate text-dim">
                  {d.subject || "(no subject)"}
                  <span className="text-faint"> — {d.text.slice(0, 160)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
