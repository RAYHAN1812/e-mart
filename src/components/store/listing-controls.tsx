"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { discountOptions, sortOptions } from "@/lib/catalog/filters";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

type Brand = { name: string; slug: string };

function useParamsUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const update = (changes: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      next.delete(k);
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x));
      else if (v !== null && v !== "") next.set(k, v);
    }
    next.delete("page");
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return { params, update, pending };
}

export function SortSelect() {
  const { params, update } = useParamsUpdater();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">সাজান</span>
      <select
        value={params.get("sort") ?? "relevance"}
        onChange={(e) => update({ sort: e.target.value === "relevance" ? null : e.target.value })}
        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      >
        {sortOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterFields({ brands, onDone }: { brands: Brand[]; onDone?: () => void }) {
  const { params, update, pending } = useParamsUpdater();
  const selected = params.getAll("brand");
  const [min, setMin] = useState(params.get("min") ?? "");
  const [max, setMax] = useState(params.get("max") ?? "");
  const toggle = (key: string) => update({ [key]: params.get(key) === "1" ? null : "1" });
  return (
    <div className={cn("space-y-7", pending && "opacity-60")}>
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">দাম (৳)</legend>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ min: min || null, max: max || null });
            onDone?.();
          }}
        >
          <input
            aria-label="সর্বনিম্ন দাম"
            inputMode="numeric"
            value={min}
            onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))}
            placeholder="সর্বনিম্ন"
            className="h-9 w-full rounded-md border border-input px-2 text-sm"
          />
          <span className="text-muted-foreground">থেকে</span>
          <input
            aria-label="সর্বোচ্চ দাম"
            inputMode="numeric"
            value={max}
            onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))}
            placeholder="সর্বোচ্চ"
            className="h-9 w-full rounded-md border border-input px-2 text-sm"
          />
          <Button type="submit" size="sm" variant="outline">
            দেখুন
          </Button>
        </form>
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="mb-3 text-sm font-semibold">স্টক ও অফার</legend>
        {[
          ["stock", "শুধু স্টকে আছে"],
          ["sale", "ছাড়ে আছে"],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={params.get(key) === "1"}
              onChange={() => toggle(key)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="mb-3 text-sm font-semibold">গ্রাহক রেটিং</legend>
        {[4, 3].map((r) => (
          <label key={r} className="flex items-center gap-2.5 text-sm">
            <input
              type="radio"
              name="rating"
              checked={params.get("rating") === String(r)}
              onChange={() => update({ rating: String(r) })}
              className="size-4 accent-[var(--brand-primary)]"
            />
            {bnNum(r)} স্টার বা বেশি
          </label>
        ))}
        {params.get("rating") ? (
          <button
            type="button"
            onClick={() => update({ rating: null })}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            যেকোনো রেটিং
          </button>
        ) : null}
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="mb-3 text-sm font-semibold">ছাড়</legend>
        {discountOptions.map((d) => (
          <label key={d} className="flex items-center gap-2.5 text-sm">
            <input
              type="radio"
              name="discount"
              checked={params.get("discount") === String(d)}
              onChange={() => update({ discount: String(d) })}
              className="size-4 accent-[var(--brand-primary)]"
            />
            {bnNum(d)}% বা বেশি ছাড়
          </label>
        ))}
        {params.get("discount") ? (
          <button
            type="button"
            onClick={() => update({ discount: null })}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            যেকোনো ছাড়
          </button>
        ) : null}
      </fieldset>
      {brands.length ? (
        <fieldset className="space-y-2.5">
          <legend className="mb-3 text-sm font-semibold">ব্র্যান্ড</legend>
          {brands.map((b) => (
            <label key={b.slug} className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(b.slug)}
                onChange={() =>
                  update({
                    brand: selected.includes(b.slug) ? selected.filter((s) => s !== b.slug) : [...selected, b.slug],
                  })
                }
                className="size-4 accent-[var(--brand-primary)]"
              />
              {b.name}
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

export function FilterSidebar({ brands }: { brands: Brand[] }) {
  return (
    <aside aria-label="ফিল্টার" className="hidden lg:block">
      <FilterFields brands={brands} />
    </aside>
  );
}

export function MobileFilters({ brands }: { brands: Brand[] }) {
  const [open, setOpen] = useState(false);
  const { params, update } = useParamsUpdater();
  const active = ["min", "max", "stock", "sale", "rating", "brand", "discount"].filter((k) => params.has(k)).length;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="outline" size="sm" className="lg:hidden">
          <SlidersHorizontal /> Filters{active ? ` (${active})` : ""}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="theme-store fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-background p-5 pb-8">
          <div className="mb-5 flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold">ফিল্টার</Dialog.Title>
            <Dialog.Close
              className="grid size-9 place-items-center rounded-full hover:bg-secondary"
              aria-label="ফিল্টার বন্ধ করুন"
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">দাম, স্টক, রেটিং ও ব্র্যান্ড দিয়ে পণ্য বাছাই করুন</Dialog.Description>
          <FilterFields brands={brands} onDone={() => setOpen(false)} />
          <div className="mt-8 grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={() =>
                update({ min: null, max: null, stock: null, sale: null, rating: null, brand: null, discount: null })
              }
            >
              সব মুছুন
            </Button>
            <Button onClick={() => setOpen(false)}>ফলাফল দেখুন</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
