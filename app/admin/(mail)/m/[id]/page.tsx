import { notFound, redirect } from "next/navigation";
import { getMail } from "@/lib/admin/mail";

// A single message opens in its conversation.
export default async function MessageLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMail(id);
  if (!m?.thread_id) notFound();
  redirect(`/admin/t/${m.thread_id}#m-${m.id}`);
}
