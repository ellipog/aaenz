import { listMail } from "@/lib/admin/mail";
import MailList from "./mail-list";

export default async function Inbox() {
  const messages = await listMail("inbox");
  return (
    <>
      <h1 className="mono m-0 mb-4 text-dim">INBOX ・ HI@AAEN.STUDIO</h1>
      <MailList folder="inbox" messages={messages} />
    </>
  );
}
