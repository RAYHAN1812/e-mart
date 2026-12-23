"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { setBuyNow } from "@/lib/stores/cart";
import type { InlineCheckout } from "./inline-checkout";

/**
 * Loads the order form the first time someone wants to order, so pages stay light for everyone who only looks.
 * If a weak connection can't bring it, the /checkout page still takes the order.
 */
export function useInlineCheckout() {
  const router = useRouter();
  const [form, setForm] = useState<{ Form: typeof InlineCheckout } | null>(null);
  const load = (line: { variantId: string; productId: string }) => {
    if (form) return;
    import("./inline-checkout").then(
      (m) => setForm({ Form: m.InlineCheckout }),
      () => {
        setBuyNow({ ...line, quantity: 1 });
        router.push("/checkout?now=1");
      },
    );
  };
  return { Form: form?.Form, load };
}
