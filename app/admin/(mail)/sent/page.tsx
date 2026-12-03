import { listMail } from "@/lib/admin/mail";
import MailList from "../mail-list";

export default async function Sent() {
  const messages = await listMail("sent");
  return (
    <>
      <h1 className="mono m-0 mb-4 text-dim">SENT</h1>
      <MailList folder="sent" messages={messages} />
    </>
  );
}
