import { listThreads } from "@/lib/admin/mail";
import type { Folder } from "@/lib/mail/worker";
import ThreadList from "./thread-list";

type Params = Promise<{ q?: string; offset?: string }>;

export function folderPage(folder: Folder, title: string, base: string) {
  return async function FolderPage({ searchParams }: { searchParams: Params }) {
    const { q, offset } = await searchParams;
    const { threads, next_offset } = await listThreads({ folder, q, offset: Number(offset) || 0, limit: 50 });
    return (
      <>
        <h1 className="mono m-0 mb-4 text-dim">{title}</h1>
        <ThreadList base={base} nextOffset={next_offset} q={q} threads={threads} />
      </>
    );
  };
}
