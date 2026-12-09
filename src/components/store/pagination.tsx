import Link from "next/link";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  total,
  perPage,
  basePath,
  params,
}: {
  page: number;
  total: number;
  perPage: number;
  basePath: string;
  params: Record<string, string | string[] | undefined>;
}) {
  const pages = Math.ceil(total / perPage);
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k === "page" || v === undefined) continue;
      (Array.isArray(v) ? v : [v]).forEach((x) => q.append(k, x));
    }
    if (p > 1) q.set("page", String(p));
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };
  const nums = [...new Set([1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages))].sort(
    (a, b) => a - b,
  );
  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className="rounded-md px-3 py-2 hover:bg-secondary">
          Previous
        </Link>
      ) : null}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 ? <span className="px-1 text-muted-foreground">…</span> : null}
          <Link
            href={href(n)}
            aria-current={n === page ? "page" : undefined}
            className={cn(
              "tabular grid size-9 place-items-center rounded-md",
              n === page ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {n}
          </Link>
        </span>
      ))}
      {page < pages ? (
        <Link href={href(page + 1)} className="rounded-md px-3 py-2 hover:bg-secondary">
          Next
        </Link>
      ) : null}
    </nav>
  );
}
