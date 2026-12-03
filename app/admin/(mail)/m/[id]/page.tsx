import Link from "next/link";
import { notFound } from "next/navigation";
import { getMail } from "@/lib/admin/mail";
import { remove } from "../../../actions";
import { button, when } from "../../../ui";

// Mail HTML renders in a sandbox with no scripts, forms or same-origin access; links open in a new tab.
const FRAME_HEAD =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: cid:; style-src 'unsafe-inline'; font-src https: data:">` +
  `<base target="_blank"><style>body{margin:16px;font-family:system-ui,sans-serif;background:#fff;color:#111}</style>`;

export default async function Reader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMail(id);
  if (!m) notFound();

  const rows: [string, string | null][] = [
    ["FROM", m.from_name ? `${m.from_name} <${m.from_addr}>` : m.from_addr],
    ["TO", m.to_addr],
    ["CC", m.cc],
    ["DATE", when(m.date)],
  ];

  return (
    <article>
      <h1 className="m-0 text-[18px] leading-snug text-bone">{m.subject || "(no subject)"}</h1>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div className="contents" key={k}>
              <dt className="mono text-faint">{k}</dt>
              <dd className="m-0 break-all text-dim">{v}</dd>
            </div>
          ))}
      </dl>
      {m.error && <p className="mono mt-3 text-red">{m.error}</p>}

      <div className="mt-6 flex flex-wrap gap-3">
        {m.folder === "inbox" && (
          <Link className={`${button} no-underline`} href={`/admin/compose?reply=${m.id}`}>
            REPLY
          </Link>
        )}
        <form action={remove}>
          <input name="id" type="hidden" value={m.id} />
          <input name="folder" type="hidden" value={m.folder} />
          <button className={button} type="submit">
            DELETE
          </button>
        </form>
      </div>

      <div className="mt-8 border-t border-line pt-6">
        {m.html ? (
          <iframe
            className="h-[70vh] w-full border-0 bg-white"
            referrerPolicy="no-referrer"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={FRAME_HEAD + m.html}
            title="message"
          />
        ) : (
          <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[13px] text-bone">{m.text ?? ""}</pre>
        )}
      </div>

      {m.attachments.length > 0 && (
        <div className="mt-6">
          <p className="mono m-0 text-faint">ATTACHMENTS ・ IN GMAIL</p>
          <ul className="m-0 mt-2 list-none p-0 text-dim">
            {m.attachments.map((a, i) => (
              <li key={i}>
                {a.filename || "(unnamed)"} <span className="text-faint">{a.mimeType} ・ {Math.ceil(a.size / 1024)} KB</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
