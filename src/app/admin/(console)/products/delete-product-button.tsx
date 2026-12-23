"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { tryAction } from "@/lib/try-action";
import { deleteProduct } from "./actions";

/** Two-step permanent delete: click Delete, type DELETE, confirm. */
export function DeleteProductButton({ id, name, redirectTo }: { id: string; name: string; redirectTo?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!open)
    return (
      <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
        Delete
      </Button>
    );
  return (
    <div
      role="alertdialog"
      aria-label={`Delete ${name}`}
      className="grid max-w-xs gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs"
    >
      <p>
        Permanently delete <strong>{name}</strong>, its variants, images and landing pages? Past orders keep their
        product details. This can&apos;t be undone.
      </p>
      <input
        className="h-8 rounded border border-input bg-background px-2"
        placeholder="Type DELETE"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Type DELETE to confirm"
      />
      {msg.error ? (
        <p role="alert" className="text-destructive">
          {msg.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={pending || text.trim().toUpperCase() !== "DELETE"}
          onClick={() =>
            start(async () => {
              const r: { ok?: string; error?: string } = await tryAction(deleteProduct(id, text));
              setMsg(r);
              if (r.ok) {
                if (redirectTo) router.push(redirectTo);
                else router.refresh();
              }
            })
          }
        >
          {pending ? "Deleting…" : "Delete permanently"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setText("");
            setMsg({});
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
