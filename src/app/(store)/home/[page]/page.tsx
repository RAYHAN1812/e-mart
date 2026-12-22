import type { Metadata } from "next";
import { Suspense } from "react";
import { ALL_PER_PAGE, HomePage } from "@/components/store/home-page";
import { Skeleton } from "@/components/ui/skeleton";
import { listProducts } from "@/lib/catalog/queries";

/** Later pages of the home page's product list. Shoppers see the address /?page=2: next.config.ts sends it here. */
export const metadata: Metadata = { alternates: { canonical: "/" } };

export async function generateStaticParams() {
  const { total } = await listProducts({ sort: "newest", perPage: ALL_PER_PAGE });
  const last = Math.max(2, Math.ceil(total / ALL_PER_PAGE));
  return Array.from({ length: last - 1 }, (_, i) => ({ page: String(i + 2) }));
}

export default function Page({ params }: PageProps<"/home/[page]">) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh p-4">
          <Skeleton className="h-96" />
        </div>
      }
    >
      <Numbered params={params} />
    </Suspense>
  );
}

async function Numbered({ params }: Pick<PageProps<"/home/[page]">, "params">) {
  const page = Number((await params).page);
  return <HomePage page={Number.isInteger(page) && page > 0 ? Math.min(page, 500) : 1} />;
}
