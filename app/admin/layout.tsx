import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "admin — aaen studios",
  robots: { index: false, follow: false },
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto min-h-screen max-w-[980px] px-4 py-10 sm:px-8">{children}</div>;
}
