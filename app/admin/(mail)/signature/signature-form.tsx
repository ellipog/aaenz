"use client";

import { useActionState, useState } from "react";
import type { Signature } from "@/lib/admin/mail";
import { signature } from "../../actions";
import { button, field } from "../../ui";

/* The preview matches what the worker sends (signatureHtml in mail-worker/src/index.ts). */
function Preview({ sig }: { sig: Signature }) {
  const lines = sig.text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return <p className="mono text-faint">NO SIGNATURE</p>;
  return (
    <div className="bg-white p-5" style={{ fontFamily: "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" }}>
      <table cellPadding={0} cellSpacing={0} style={{ fontSize: 13, lineHeight: 1.5, color: "#555" }}>
        <tbody>
          <tr>
            {sig.logo && (
              <td style={{ paddingRight: 14, verticalAlign: "top" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="Aaen Studios" height={40} src="/assets/logo-mark.png" style={{ display: "block" }} width={40} />
              </td>
            )}
            <td style={{ verticalAlign: "top", ...(sig.logo ? { borderLeft: "1px solid #ddd", paddingLeft: 14 } : {}) }}>
              {lines.map((l, i) => (
                <div key={i} style={i === 0 ? { color: "#111", fontWeight: 700 } : undefined}>
                  {l}
                </div>
              ))}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const SHORT = "Elliot";
const FULL = "Elliot Strand Aaen";

function withName(text: string, full: boolean): string {
  const [first, ...rest] = text.split("\n");
  const name = first.trim() === SHORT || first.trim() === FULL ? (full ? FULL : SHORT) : first;
  return [name, ...rest].join("\n");
}

export default function SignatureForm({ initial, suggested }: { initial: Signature; suggested: Signature }) {
  const [state, action, pending] = useActionState(signature, null);
  const [sig, setSig] = useState(initial);
  const full = sig.text.split("\n")[0].trim() === FULL;
  return (
    <form action={action} className="grid gap-6">
      <label className="block">
        <span className="mono text-faint">TEXT</span>
        <textarea
          className={`${field} min-h-[120px] resize-y`}
          name="text"
          onChange={(e) => setSig({ ...sig, text: e.target.value })}
          value={sig.text}
        />
      </label>
      <label className="mono flex items-center gap-3 text-dim">
        <input checked={sig.logo} className="accent-red" name="logo" onChange={(e) => setSig({ ...sig, logo: e.target.checked })} type="checkbox" />
        MARK
      </label>
      <label className="mono flex items-center gap-3 text-dim">
        <input
          checked={full}
          className="accent-red"
          onChange={(e) => setSig({ ...sig, text: withName(sig.text, e.target.checked) })}
          type="checkbox"
        />
        FULL NAME
      </label>
      <Preview sig={sig} />
      <div className="flex flex-wrap items-center gap-3">
        <button className={button} disabled={pending} type="submit">
          {pending ? "…" : "SAVE"}
        </button>
        <button className={button} onClick={() => setSig(suggested)} type="button">
          SUGGESTED
        </button>
        {state && <span className={`mono ${state === "Saved." ? "text-dim" : "text-red"}`}>{state.toUpperCase()}</span>}
      </div>
    </form>
  );
}
