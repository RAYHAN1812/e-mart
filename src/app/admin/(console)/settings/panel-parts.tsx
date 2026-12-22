import Link from "next/link";
import type { StaffContext } from "@/lib/auth/permissions";
import type { SettingRow } from "@/lib/settings/versions";
import { cn } from "@/lib/utils";

export type PanelProps = { rows: SettingRow[]; readOnly: boolean; ctx: StaffContext };

export const valueOf = <T,>(rows: SettingRow[], key: string, fallback: T) =>
  (rows.find((r) => r.key === key)?.value as T | undefined) ?? fallback;

export function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint ? <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{hint}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

const tones = {
  good: "bg-success/10 text-success",
  bad: "bg-destructive/10 text-destructive",
  neutral: "bg-secondary text-muted-foreground",
} as const;

export function Badge({ tone, children }: { tone: keyof typeof tones; children: React.ReactNode }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

/** Label and value lines that wrap on phones. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 font-medium break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const More = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="text-sm font-medium text-primary underline underline-offset-2">
    {children}
  </Link>
);

export const dhaka = (d: string | null | undefined) =>
  d
    ? new Date(d).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Dhaka",
      })
    : "Never";
