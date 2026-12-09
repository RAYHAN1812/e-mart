"use client";
import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitReview, type ReviewState } from "@/app/(store)/products/[slug]/review-actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ReviewForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(submitReview, {});
  const [rating, setRating] = useState(0);
  if (state.ok)
    return (
      <p className="rounded-lg bg-success/10 p-4 text-success">Thanks. Your review will appear after a quick check.</p>
    );
  return (
    <form action={action} className="grid gap-4 rounded-xl border p-5">
      <h3 className="font-medium">Write a review</h3>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <fieldset>
        <legend className="mb-1 text-sm">Your rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              aria-pressed={rating === n}
            >
              <Star className={cn("size-7", n <= rating ? "fill-accent stroke-accent" : "stroke-input")} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1.5 text-sm">
        Title (optional)
        <input name="title" maxLength={120} className="h-10 rounded-md border border-input px-3" />
      </label>
      <label className="grid gap-1.5 text-sm">
        Your review
        <textarea
          name="body"
          required
          minLength={10}
          maxLength={3000}
          rows={4}
          className="rounded-md border border-input px-3 py-2"
        />
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Sending…" : "Submit review"}
      </Button>
    </form>
  );
}
