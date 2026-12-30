"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

type Suggestion =
  | { type: "product"; slug: string; name: string; price: number; image: string | null }
  | { type: "category"; slug: string; name: string };

export function SearchBox({
  className,
  autoFocus,
  categories,
  label = "Search products",
  placeholder = "Search products, brands and categories",
}: {
  className?: string;
  autoFocus?: boolean;
  categories?: { slug: string; name: string }[];
  label?: string;
  placeholder?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [found, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLFormElement>(null);
  const items = q.trim().length < 2 ? [] : found;

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as {
          products: Omit<Extract<Suggestion, { type: "product" }>, "type">[];
          categories: Omit<Extract<Suggestion, { type: "category" }>, "type">[];
        };
        setItems([
          ...data.categories.map((c) => ({ ...c, type: "category" as const })),
          ...data.products.map((p) => ({ ...p, type: "product" as const })),
        ]);
        setActive(-1);
        setOpen(true);
      } catch {
        // Aborted or offline: keep the previous suggestions.
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (s: Suggestion) => {
    setOpen(false);
    router.push(s.type === "product" ? `/product/${s.slug}` : `/c/${s.slug}`);
  };

  return (
    <form
      ref={box}
      role="search"
      aria-label={label}
      action="/search"
      className={cn("relative", className)}
      onSubmit={(e) => {
        if (active >= 0 && items[active]) {
          e.preventDefault();
          go(items[active]);
        }
      }}
    >
      <div className="flex h-11 overflow-hidden rounded-md border-2 border-primary bg-background focus-within:ring-3 focus-within:ring-accent/40">
        {categories?.length ? (
          <select
            name="c"
            aria-label="Category"
            defaultValue=""
            className="hidden max-w-40 border-r bg-secondary px-2 text-xs text-foreground -outline-offset-2 lg:block"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
        <input
          name="q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, items.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, -1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder={placeholder}
          aria-label="Search products"
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className="h-full min-w-0 flex-1 bg-background px-3 text-base outline-none placeholder:text-muted-foreground md:text-sm"
        />
        <button
          type="submit"
          aria-label="Search"
          className="flex items-center gap-1.5 bg-accent px-4 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
        >
          <Search className="size-5" aria-hidden="true" />
          <span className="hidden xl:inline">Search</span>
        </button>
      </div>
      {open && items.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-2 animate-in overflow-hidden rounded-xl border bg-popover py-1 shadow-[0_24px_60px_-20px_rgb(0_60_38/0.35)] fade-in-0 slide-in-from-top-1"
        >
          {items.map((s, i) => (
            <li
              key={`${s.type}-${s.slug}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                go(s);
              }}
              onMouseEnter={() => setActive(i)}
              className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm aria-selected:bg-secondary"
            >
              {s.type === "product" ? (
                <>
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-surface">
                    {s.image ? <Image src={s.image} alt="" fill sizes="40px" className="object-cover" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 max-sm:break-words sm:truncate">{s.name}</span>
                  <span className="tabular text-muted-foreground">{formatBDT(s.price)}</span>
                </>
              ) : (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/8 text-primary">
                    <Search className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex-1">
                    {s.name} <span className="text-muted-foreground">in categories</span>
                  </span>
                </>
              )}
            </li>
          ))}
          <li className="border-t px-3 pt-2 pb-1 text-xs text-muted-foreground">Press Enter to see all results</li>
        </ul>
      ) : null}
    </form>
  );
}
