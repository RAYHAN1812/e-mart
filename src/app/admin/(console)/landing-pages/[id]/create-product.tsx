"use client";
import { useRef, useState, useTransition } from "react";
import { pictureInput, PictureList, type Picture } from "@/components/admin/picture-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseTakaToPaisa } from "@/lib/admin/product-validation";
import { tryAction } from "@/lib/try-action";
import { createLandingProduct, type LandingProductResult } from "../actions";
import type { PreviewProduct } from "./live-preview";

const fieldCls = "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

/** Creates a catalog product from the landing-page editor, with its images and price. */
export function CreateLandingProduct({
  categories,
  canWrite,
  onCreated,
}: {
  categories: { id: string; name: string; depth?: number }[];
  canWrite: boolean;
  onCreated: (p: PreviewProduct) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<"active" | "draft">("active");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const uploaded = useRef<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [track, setTrack] = useState(false);
  const [stock, setStock] = useState("0");
  const [price, setPrice] = useState("");
  const [compare, setCompare] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError("");
      const amount = parseTakaToPaisa(price);
      const before = parseTakaToPaisa(compare);
      if (!amount) return setError("Enter a price like 500 or 499.50.");
      if (Number.isNaN(before)) return setError("The previous price isn't a valid amount.");
      const send = createLandingProduct({
        name,
        description,
        category_id: categoryId,
        status,
        images: pictures.map(pictureInput),
        unused_files: uploaded.current.filter((path) => !pictures.some((x) => x.storage_path === path)),
        track_stock: track,
        stock: Number(stock) || 0,
        packages: [{ label: "Default", price: amount, compare_at: before, is_default: true }],
      });
      const r: LandingProductResult = await tryAction(send);
      if (r.error || !r.product) return setError(r.error ?? "The product couldn't be created.");
      onCreated(r.product);
    });

  const off = !canWrite || pending;
  return (
    <div className="space-y-4 rounded-lg border bg-secondary/20 p-3.5">
      <p className="text-xs text-muted-foreground">
        This adds a real product to your catalog. The landing page can only go live while the product is Active. The
        page then uses it. To sell it in packs, write them yourself in “Packs and prices” after creating it.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="np-name">Product name *</Label>
          <Input id="np-name" value={name} onChange={(e) => setName(e.target.value)} disabled={off} maxLength={200} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="np-cat">Category *</Label>
          <select
            id="np-cat"
            className={fieldCls}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={off}
          >
            <option value="">Choose a category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {`${"– ".repeat(c.depth ?? 0)}${c.name}`}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="np-status">Status</Label>
          <select
            id="np-status"
            className={fieldCls}
            value={status}
            onChange={(e) => setStatus(e.target.value as "active" | "draft")}
            disabled={off}
          >
            <option value="active">Active (shown on the shop)</option>
            <option value="draft">Draft (hidden)</option>
          </select>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="np-desc">Description</Label>
          <textarea
            id="np-desc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={off}
            maxLength={20000}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
      </div>

      <fieldset className="space-y-2" disabled={off}>
        <legend className="text-sm font-medium">Images (the first one is the main image)</legend>
        <PictureList
          pictures={pictures}
          onChange={setPictures}
          onUploaded={(path) => uploaded.current.push(path)}
          onBusy={setUploading}
        />
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="np-price">Price (৳) *</Label>
          <Input
            id="np-price"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            disabled={off}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="np-compare">Previous price (৳, optional)</Label>
          <Input
            id="np-compare"
            inputMode="decimal"
            value={compare}
            onChange={(e) => setCompare(e.target.value)}
            disabled={off}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} disabled={off} />
          Track stock
        </label>
        {track ? (
          <Input
            aria-label="Stock"
            className="w-28"
            inputMode="numeric"
            value={stock}
            onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
            disabled={off}
          />
        ) : (
          <span className="text-xs text-muted-foreground">Not tracked: always available.</span>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="button" onClick={submit} disabled={off || uploading}>
        {pending ? "Creating…" : uploading ? "Adding pictures…" : "Create product and use it here"}
      </Button>
    </div>
  );
}
