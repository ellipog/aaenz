import { listGrants } from "@/lib/admin/mail";
import { revokeApp } from "../../actions";
import { when } from "../../ui";

export default async function ConnectedApps() {
  const grants = await listGrants();
  return (
    <>
      <h1 className="mono m-0 mb-4 text-dim">CONNECTED APPS ・ AAEN.STUDIO/MCP</h1>
      {grants.length === 0 ? (
        <p className="mono text-faint">NONE</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {grants.map((g) => (
            <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-line px-1 py-3" key={g.id}>
              <span className="text-bone">
                {g.client_name || g.client_id}
                <span className="block break-all text-faint">
                  {g.redirect_uris.map((u) => { try { return new URL(u).host || u; } catch { return u; } }).join(", ")}
                  {" ・ connected "}
                  {when(g.created)}
                  {g.last_used ? ` ・ last used ${when(g.last_used)}` : ""}
                </span>
              </span>
              <form action={revokeApp}>
                <input name="id" type="hidden" value={g.id} />
                <button className="mono border border-line px-3 py-1.5 text-dim hover:border-red hover:text-red" type="submit">
                  REVOKE
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
