import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shown inside the shop layout when a product, category or page doesn't exist. */
export default function StoreNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:py-28">
      <p className="font-display text-6xl font-bold text-primary">404</p>
      <h1 className="mt-4 font-display text-2xl font-bold sm:text-3xl">Page not found</h1>
      <p className="mt-3 text-muted-foreground">
        The link may be wrong, or the product is no longer sold. Try searching or go back to the homepage.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">Go to homepage</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/products">View all products</Link>
        </Button>
      </div>
    </div>
  );
}
