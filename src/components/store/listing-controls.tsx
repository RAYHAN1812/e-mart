"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { discountOptions, sortOptions } from "@/lib/catalog/sort-options";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/store/modal";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

type Brand = { name: string; slug: string };

/** The choices in the address. A choice shows at once and the products follow, so quick choices add up on a slow phone. */
function useListingParams() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useOptimistic(useSearchParams().toString());
  const params = new URLSearchParams(query);
  const [pending, start] = useTransition();
  const update = (changes: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(query);
    for (const [k, v] of Object.entries(changes)) {
      next.delete(k);
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x));
      else if (v !== null && v !== "") next.set(k, v);
    }
    next.delete("page");
    start(() => {
      setQuery(next.toString());
      router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    });
  };
  return { params, update, pending };
}

export function SortSelect() {
  const { params, update } = useListingParams();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Sort by</span>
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

type FieldProps = { brands: Brand[]; listing: ReturnType<typeof useListingParams>; onDone?: () => void };

function FilterFields({ brands, listing: { params, update, pending }, onDone }: FieldProps) {
  const selected = params.getAll("brand");
  const [min, setMin] = useState(params.get("min") ?? "");
  const [max, setMax] = useState(params.get("max") ?? "");
  const toggle = (key: string) => update({ [key]: params.get(key) === "1" ? null : "1" });
  return (
    <div className={cn("space-y-7", pending && "opacity-60")}>
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">Price (৳)</legend>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ min: min || null, max: max || null });
            onDone?.();
          }}
        >
          <input
            aria-label="Minimum price"
            inputMode="numeric"
            value={min}
            onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))}
            placeholder="Min"
            className="h-9 w-full rounded-md border border-input px-2 text-base md:text-sm"
          />
          <span className="text-muted-foreground">to</span>
          <input
            aria-label="Maximum price"
            inputMode="numeric"
            value={max}
            onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))}
            placeholder="Max"
            className="h-9 w-full rounded-md border border-input px-2 text-base md:text-sm"
          />
          <Button type="submit" size="sm" variant="outline">
            Go
          </Button>
        </form>
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="mb-3 text-sm font-semibold">Availability and offers</legend>
        {[
          ["stock", "In stock only"],
          ["sale", "On sale"],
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
        <legend className="mb-3 text-sm font-semibold">Customer rating</legend>
        {[4, 3].map((r) => (
          <label key={r} className="flex items-center gap-2.5 text-sm">
            <input
              type="radio"
              name="rating"
              checked={params.get("rating") === String(r)}
              onChange={() => update({ rating: String(r) })}
              className="size-4 accent-[var(--brand-primary)]"
            />
            {bnNum(r)} stars or more
          </label>
        ))}
        {params.get("rating") ? (
          <button
            type="button"
            onClick={() => update({ rating: null })}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Any rating
          </button>
        ) : null}
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="mb-3 text-sm font-semibold">Discount</legend>
        {discountOptions.map((d) => (
          <label key={d} className="flex items-center gap-2.5 text-sm">
            <input
              type="radio"
              name="discount"
              checked={params.get("discount") === String(d)}
              onChange={() => update({ discount: String(d) })}
              className="size-4 accent-[var(--brand-primary)]"
            />
            {bnNum(d)}% or more off
          </label>
        ))}
        {params.get("discount") ? (
          <button
            type="button"
            onClick={() => update({ discount: null })}
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Any discount
          </button>
        ) : null}
      </fieldset>
      {brands.length ? (
        <fieldset className="space-y-2.5">
          <legend className="mb-3 text-sm font-semibold">Brands</legend>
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
  const listing = useListingParams();
  return (
    <aside aria-label="Filters" className="hidden lg:block">
      <FilterFields brands={brands} listing={listing} />
    </aside>
  );
}

export function MobileFilters({ brands }: { brands: Brand[] }) {
  const [open, setOpen] = useState(false);
  /** Starts the fields afresh after "Clear all", so a typed price goes too. */
  const [cleared, setCleared] = useState(0);
  const listing = useListingParams();
  const { params, update } = listing;
  const active = ["min", "max", "stock", "sale", "rating", "brand", "discount"].filter((k) => params.has(k)).length;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="lg:hidden"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal /> Filters{active ? ` (${active})` : ""}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        label="Filters"
        className="inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-background p-5 pb-8"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Filters</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid size-9 place-items-center rounded-full hover:bg-secondary"
            aria-label="Close filters"
          >
            <X className="size-5" />
          </button>
        </div>
        <FilterFields key={cleared} brands={brands} listing={listing} onDone={() => setOpen(false)} />
        <div className="mt-8 grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            onClick={() => {
              update({ min: null, max: null, stock: null, sale: null, rating: null, brand: null, discount: null });
              setCleared(cleared + 1);
            }}
          >
            Clear all
          </Button>
          <Button onClick={() => setOpen(false)}>Show results</Button>
        </div>
      </Modal>
    </>
  );
}
