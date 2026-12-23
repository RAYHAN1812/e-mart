"use client";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LandingReview } from "@/lib/landing/config";
import { mediaUrl } from "@/lib/media";
import { sendPhoto } from "@/lib/photo-upload";
import { uploadLandingImage } from "../actions";

const areaCls = "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const newId = () => `rev-${Math.random().toString(36).slice(2, 10)}`;

/** Customer reviews written for this page. Nothing shows to visitors until "Published" is ticked. */
export function LandingReviewsEditor({
  items,
  onChange,
  canWrite,
}: {
  items: LandingReview[];
  onChange: (items: LandingReview[]) => void;
  canWrite: boolean;
}) {
  const [error, setError] = useState("");
  const patch = (i: number, p: Partial<LandingReview>) => onChange(items.map((r, x) => (x === i ? { ...r, ...p } : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const upload = async (i: number, files: FileList | null) => {
    if (!files?.[0]) return;
    setError("");
    const res = await sendPhoto(files[0], uploadLandingImage);
    if (res.error || !res.path) setError(res.error ?? "Upload failed.");
    else patch(i, { image_path: res.path });
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Reviews you add here replace the product&apos;s own reviews on this page once one is published. Unpublished
          reviews stay saved but hidden.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canWrite || items.length >= 30}
          onClick={() =>
            onChange([...items, { id: newId(), name: "", text: "", rating: 5, image_path: "", published: false }])
          }
        >
          <Plus className="mr-1 size-3.5" />
          Add review
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
          No reviews yet. Nothing is added or published for you.
        </p>
      ) : (
        items.map((r, i) => {
          const photo = r.image_path ? mediaUrl(r.image_path, "site-media") : null;
          return (
            <div key={r.id} className="space-y-2 rounded-lg border bg-secondary/20 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="min-w-40 flex-1"
                  value={r.name}
                  maxLength={80}
                  placeholder="Customer name"
                  aria-label={`Review ${i + 1} customer name`}
                  disabled={!canWrite}
                  onChange={(e) => patch(i, { name: e.target.value })}
                />
                <select
                  aria-label={`Review ${i + 1} rating`}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={r.rating}
                  disabled={!canWrite}
                  onChange={(e) => patch(i, { rating: Number(e.target.value) })}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} stars
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={r.published}
                    disabled={!canWrite}
                    onChange={(e) => patch(i, { published: e.target.checked })}
                  />
                  Published
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Move up"
                  disabled={!canWrite || i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Move down"
                  disabled={!canWrite || i === items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  aria-label={`Delete review ${i + 1}`}
                  disabled={!canWrite}
                  onClick={() => onChange(items.filter((_, x) => x !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <textarea
                className={`${areaCls} min-h-16`}
                value={r.text}
                maxLength={600}
                placeholder="What the customer said"
                aria-label={`Review ${i + 1} text`}
                disabled={!canWrite}
                onChange={(e) => patch(i, { text: e.target.value })}
              />
              <div className="flex items-center gap-3 text-sm">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" className="size-10 rounded-full border object-cover" />
                ) : null}
                <label className="text-xs text-muted-foreground">
                  Customer photo (optional){" "}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={!canWrite}
                    onChange={(e) => upload(i, e.target.files)}
                  />
                </label>
                {photo ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!canWrite}
                    onClick={() => patch(i, { image_path: "" })}
                  >
                    Remove photo
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
