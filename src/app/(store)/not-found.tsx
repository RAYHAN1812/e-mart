import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shown inside the shop layout when a product, category or page doesn't exist. */
export default function StoreNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:py-28">
      <p className="font-display text-6xl font-bold text-primary">৪০৪</p>
      <h1 className="mt-4 font-display text-2xl font-bold sm:text-3xl">পাতাটি পাওয়া যায়নি</h1>
      <p className="mt-3 text-muted-foreground">
        লিংকটি ভুল হতে পারে, অথবা পণ্যটি আর বিক্রি হচ্ছে না। খুঁজে দেখুন বা হোমপেজে ফিরে যান।
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">হোমপেজে যান</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/products">সব পণ্য দেখুন</Link>
        </Button>
      </div>
    </div>
  );
}
