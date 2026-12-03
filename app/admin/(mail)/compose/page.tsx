import { getMail } from "@/lib/admin/mail";
import ComposeForm from "./compose-form";

export default async function Compose({ searchParams }: { searchParams: Promise<{ reply?: string }> }) {
  const { reply } = await searchParams;
  const orig = reply ? await getMail(reply) : null;

  let initial = { to: "", subject: "", text: "", replyTo: "" };
  if (orig) {
    const quoted = (orig.text ?? "")
      .split("\n")
      .map((l) => `> ${l}`)
      .join("\n");
    initial = {
      to: orig.from_addr ?? "",
      subject: /^re:/i.test(orig.subject ?? "") ? (orig.subject ?? "") : `Re: ${orig.subject ?? ""}`,
      text: `\n\nOn ${new Date(orig.date).toUTCString()}, ${orig.from_name || orig.from_addr} wrote:\n${quoted}`,
      replyTo: orig.id,
    };
  }

  return (
    <>
      <h1 className="mono m-0 mb-2 text-dim">{orig ? "REPLY" : "COMPOSE"} ・ FROM HI@AAEN.STUDIO</h1>
      <ComposeForm initial={initial} />
    </>
  );
}
