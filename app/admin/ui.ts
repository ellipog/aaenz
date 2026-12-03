export const field =
  "w-full rounded-none border-b border-line bg-transparent px-1 py-2.5 font-mono text-[14px] leading-relaxed text-bone placeholder:text-faint outline-none transition-colors focus:border-red";

export const button =
  "mono border border-line px-5 py-2.5 text-bone transition-colors hover:border-red hover:text-red disabled:opacity-50";

const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function when(ms: number): string {
  return fmt.format(new Date(ms));
}
