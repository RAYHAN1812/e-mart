"use client";
import { Button } from "@/components/ui/button";
import { showToast } from "@/lib/stores/toast";
import { Answer } from "@/components/admin/action-form";
import { useSend } from "@/components/admin/use-send";
import { moderateReview } from "./actions";

/** Publishes or rejects one review, with an answer of the shop below it. */
export function ReviewForm({
  id,
  productId,
  reply,
  status,
}: {
  id: string;
  productId: string;
  reply: string;
  status: string;
}) {
  // In the corner of the screen, because the review leaves this list.
  const { state, pending, form } = useSend(moderateReview, {
    onOk: (r) => showToast({ title: r.ok ?? "Saved." }, 5000),
  });
  return (
    <form {...form} className="mt-3 grid gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="productId" value={productId} />
      <textarea
        name="reply"
        rows={2}
        maxLength={2000}
        defaultValue={reply}
        placeholder="Public reply (optional)"
        aria-label="Public reply"
        className="rounded-md border border-input bg-background px-3 py-2"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          name="status"
          value="approved"
          size="sm"
          variant={status === "approved" ? "outline" : "default"}
          disabled={pending}
        >
          {status === "approved" ? "Save reply" : "Publish"}
        </Button>
        {status !== "rejected" ? (
          <Button type="submit" name="status" value="rejected" size="sm" variant="outline" disabled={pending}>
            Reject
          </Button>
        ) : null}
        {state.error ? <Answer state={state} /> : null}
      </div>
    </form>
  );
}
