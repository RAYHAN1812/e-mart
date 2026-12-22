"use client";
import Link from "next/link";
import { Heart, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { recentStore, wishlistStore } from "@/lib/stores/lists";
import { ProductCard, toCardData } from "./product-card";
import { useProductCards } from "./use-product-cards";

function Grid({ ids, empty }: { ids: string[]; empty: React.ReactNode }) {
  const { items, loading } = useProductCards(ids);
  if (!ids.length) return <>{empty}</>;
  return (
    <>
      <h2 className="sr-only">Product list</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {loading
          ? ids.slice(0, 8).map((id) => (
              <li key={id}>
                <Skeleton className="aspect-[4/5] rounded-xl" />
              </li>
            ))
          : items.map((p) => (
              <li key={p.id}>
                <ProductCard product={toCardData(p)} />
              </li>
            ))}
      </ul>
    </>
  );
}

function Empty({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed px-6 py-16 text-center">
      <span className="text-primary">{icon}</span>
      <h2 className="mt-3 font-display text-xl">{title}</h2>
      <p className="mt-1 max-w-sm text-muted-foreground">{body}</p>
      <Button asChild className="mt-5">
        <Link href="/products">Browse products</Link>
      </Button>
    </div>
  );
}

export function WishlistGrid() {
  const ids = wishlistStore.use();
  return (
    <>
      <p className="mb-5 text-muted-foreground" aria-live="polite">
        {ids.length ? `${ids.length} saved ${ids.length === 1 ? "item" : "items"}` : null}
      </p>
      <Grid
        ids={ids}
        empty={
          <Empty
            icon={<Heart className="size-8" />}
            title="Your wishlist is empty"
            body="Tap the heart on any product to save it here for later."
          />
        }
      />
    </>
  );
}

export function RecentGrid() {
  const ids = recentStore.use();
  return (
    <>
      {ids.length ? (
        <div className="mb-5 flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => recentStore.set(() => [])}>
            Clear history
          </Button>
        </div>
      ) : null}
      <Grid
        ids={ids}
        empty={
          <Empty
            icon={<History className="size-8" />}
            title="Nothing viewed yet"
            body="Products you open will show up here so you can find them again."
          />
        }
      />
    </>
  );
}
