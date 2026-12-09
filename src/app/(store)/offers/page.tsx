import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { ProductListing } from "@/components/store/product-listing";

export const metadata: Metadata = {
  title: "আজকের অফার",
  description: "ছাড়ে থাকা সব পণ্য, সবচেয়ে বেশি ছাড় আগে। দাম, ব্র্যান্ড ও ছাড়ের হার দিয়ে বাছাই করুন।",
  alternates: { canonical: "/offers" },
};

export default function OffersPage({ searchParams }: PageProps<"/offers">) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ name: "আজকের অফার", href: "/offers" }]} />
        <HomeButton />
      </div>
      <h1 className="mt-3 mb-2 font-display text-2xl font-bold sm:text-3xl">আজকের অফার</h1>
      <p className="mb-6 text-sm text-muted-foreground">ছাড়ে থাকা সব পণ্য। দাম আর স্টক প্রতি মুহূর্তে হালনাগাদ হয়।</p>
      <ProductListing base={{ onSale: true }} defaultSort="discount" searchParams={searchParams} basePath="/offers" />
    </div>
  );
}
