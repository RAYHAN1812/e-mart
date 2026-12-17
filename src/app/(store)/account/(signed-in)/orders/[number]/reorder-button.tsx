"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { addToCart } from "@/lib/stores/cart";
import { reorderLines } from "./reorder";

/** Puts this order's items that are still available into the cart. The customer then reviews and confirms. */
export function ReorderButton({ number }: { number: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg("");
            const r = await reorderLines(number);
            if (!r.ok) return setMsg(r.error);
            if (!r.lines.length) return setMsg("None of these items are available right now.");
            r.lines.forEach(addToCart);
            if (r.skipped.length) {
              setMsg(
                `Not available now and left out: ${r.skipped.join(", ")}. Prices may have changed; check your cart.`,
              );
              return;
            }
            router.push("/cart");
          })
        }
      >
        {pending ? "Adding…" : "Order these items again"}
      </Button>
      {msg ? (
        <p role="status" className="text-sm text-muted-foreground">
          {msg}{" "}
          {msg.startsWith("Not available") ? (
            <button type="button" className="text-primary underline" onClick={() => router.push("/cart")}>
              Go to cart
            </button>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
