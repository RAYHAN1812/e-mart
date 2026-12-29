"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { discountOptions, sortOptions } from "@/lib/catalog/sort-options";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/store/modal";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

type Brand = { name: string; slug: string };

/** The choices in the address, or null on a page that is saved whole: there is none, and asking would need the server. */
const Address = createContext<string | null>(null);

export function AddressFilters({ children }: { children: React.ReactNode }) {
  return <Address value={useSearchParams().toString()}>{children}</Address>;
}

/** The choices in the address. A choice shows at once and the products follow, so quick choices add up on a slow phone. */
function useListingParams() {
  const router = useRouter();
  const pathname = usePathname();
  const address = useContext(Address);
  const [query, setQuery] = useOptimistic(address ?? "");
  const params = new URLSearchParams(query);
  const [pending, start] = useTransition();
  const update = (changes: Record<string, string | string[] | null>) => {
    // A saved page leaves out what else is in the address, such as the name of an advert: keep it.
    const next = new URLSearchParams(address === null && !query ? window.location.search : query);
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

/** Set while a choice made in the open filter panel is on its way: how far the panel is scrolled. */
let choosing: number | null = null;

/**
 * Whether the filter panel is open. A choice on a saved list opens another page, made for that choice, and "Clear all"
 * goes back to the saved one. The panel comes along as it was, but the browser's Back button never opens one.
 */
function usePanel(pending: boolean) {
  const [open, setOpen] = useState(false);
  const inside = useRef<HTMLDivElement>(null);
  const scrollTo = useRef(0);
  const panel = () => inside.current?.closest<HTMLElement>("[role=dialog]");
  // This page comes into view, or leaves it.
  useLayoutEffect(() => {
    if (choosing !== null) {
      scrollTo.current = choosing;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a page kept in memory is shown again, not made anew
      setOpen(true);
    }
    return () => setOpen(false);
  }, []);
  useLayoutEffect(() => {
    const to = panel();
    if (!open || !to) return;
    to.scrollTop = scrollTo.current;
    scrollTo.current = 0;
  }, [open]);
  useEffect(() => {
    if (!pending) choosing = null;
  }, [pending]);
  return {
    open,
    inside,
    show: () => setOpen(true),
    close: () => {
      choosing = null;
      setOpen(false);
    },
    choose: () => {
      const from = panel();
      if (!from) return;
      choosing = from.scrollTop;
      from.onscroll = () => {
        if (choosing !== null) choosing = from.scrollTop;
      };
    },
  };
}

export function MobileFilters({ brands }: { brands: Brand[] }) {
  /** Starts the fields afresh after "Clear all", so a typed price goes too. */
  const [cleared, setCleared] = useState(0);
  const listing = useListingParams();
  const { params, pending } = listing;
  const { open, inside, show, close, choose } = usePanel(pending);
  const update: typeof listing.update = (changes) => {
    choose();
    listing.update(changes);
  };
  const active = ["min", "max", "stock", "sale", "rating", "brand", "discount"].filter((k) => params.has(k)).length;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="lg:hidden"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={show}
      >
        <SlidersHorizontal /> Filters{active ? ` (${active})` : ""}
      </Button>
      <Modal
        open={open}
        onClose={close}
        label="Filters"
        className="inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-background p-5 pb-8"
      >
        <div ref={inside} className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Filters</h2>
          <button
            type="button"
            onClick={close}
            className="grid size-9 place-items-center rounded-full hover:bg-secondary"
            aria-label="Close filters"
          >
            <X className="size-5" />
          </button>
        </div>
        <FilterFields key={cleared} brands={brands} listing={{ ...listing, update }} onDone={close} />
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
          <Button onClick={close}>Show results</Button>
        </div>
      </Modal>
    </>
  );
}
