"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GitCompare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProductCardRow } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { compareStore, toggleCompare } from "@/lib/stores/lists";
import { Price } from "./price";
import { Rating } from "./rating";

type Spec = { product_id: string; group_name: string; label: string; value: string };

export function CompareTable() {
  const ids = compareStore.use();
  const key = ids.join(",");
  const [data, setData] = useState<{ key: string; cards: ProductCardRow[]; specs: Spec[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    fetch(`/api/products/compare?ids=${key}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { cards: [], specs: [] }))
      .then((d) => setData({ key, ...d }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [key]);

  if (!ids.length)
    return (
      <div className="grid place-items-center rounded-xl border border-dashed px-6 py-16 text-center">
        <GitCompare className="size-8 text-primary" />
        <h2 className="mt-3 font-display text-xl">No products to compare</h2>
        <p className="mt-1 max-w-sm text-muted-foreground">
          Open a product and choose Compare. You can compare up to 4 at a time.
        </p>
        <Button asChild className="mt-5">
          <Link href="/products">Browse products</Link>
        </Button>
      </div>
    );
  if (!data || data.key !== key) return <Skeleton className="h-96 rounded-xl" />;

  const { cards, specs } = data;
  const labels = [...new Set(specs.map((s) => s.label))];
  const value = (pid: string, label: string) =>
    specs.find((s) => s.product_id === pid && s.label === label)?.value ?? "–";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed text-sm">
        <caption className="sr-only">Product comparison</caption>
        <thead>
          <tr>
            <td className="w-36" />
            {cards.map((c) => (
              <th key={c.id} scope="col" className="p-3 text-left align-top font-normal">
                <div className="relative aspect-square overflow-hidden rounded-lg bg-surface">
                  <Image
                    src={mediaUrl(c.image_path) ?? "/samples/tote.jpg"}
                    alt=""
                    fill
                    sizes="200px"
                    className="object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => toggleCompare(c.id)}
                    className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-white shadow-sm"
                    aria-label={`Remove ${c.name} from compare`}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <Link href={`/products/${c.slug}`} className="mt-3 line-clamp-2 font-medium hover:underline">
                  {c.name}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y border-y">
          <Row label="Price">
            {cards.map((c) => (
              <td key={c.id} className="p-3">
                <Price price={c.price} compareAt={c.compare_at_price} />
              </td>
            ))}
          </Row>
          <Row label="Rating">
            {cards.map((c) => (
              <td key={c.id} className="p-3">
                {c.rating_count ? <Rating value={Number(c.rating_avg)} count={c.rating_count} /> : "No reviews yet"}
              </td>
            ))}
          </Row>
          <Row label="Brand">
            {cards.map((c) => (
              <td key={c.id} className="p-3">
                {c.brand_name ?? "–"}
              </td>
            ))}
          </Row>
          <Row label="Availability">
            {cards.map((c) => (
              <td key={c.id} className="p-3">
                {c.available > 0 ? "In stock" : "Out of stock"}
              </td>
            ))}
          </Row>
          {labels.map((l) => (
            <Row key={l} label={l}>
              {cards.map((c) => (
                <td key={c.id} className="p-3">
                  {value(c.id, l)}
                </td>
              ))}
            </Row>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr>
      <th scope="row" className="p-3 text-left font-normal text-muted-foreground">
        {label}
      </th>
      {children}
    </tr>
  );
}
