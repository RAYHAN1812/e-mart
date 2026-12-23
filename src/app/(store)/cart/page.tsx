import type { Metadata } from "next";
import { SiteText, siteTextValue } from "@/components/site-text";
import { CartView } from "@/components/checkout/cart-view";

export const metadata: Metadata = { title: "কার্ট", robots: { index: false } };

export default async function CartPage() {
  const emptyText = (await siteTextValue("cart.empty")) ?? "";
  return (
    <div lang="bn" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <SiteText slot="cart.heading" as="h1" className="mb-5 font-sans text-2xl font-bold sm:text-3xl" />
      <CartView emptyText={emptyText} />
    </div>
  );
}
