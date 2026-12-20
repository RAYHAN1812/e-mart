"use client";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseTakaToPaisa } from "@/lib/admin/product-validation";
import { mediaUrl } from "@/lib/media";
import { uploadProductImage } from "../../products/actions";
import { createLandingProduct, type LandingProductResult } from "../actions";
import type { PreviewProduct } from "./live-preview";

type Pkg = { label: string; description: string; price: string; compare: string; active: boolean };
const fieldCls = "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const newPkg = (label = ""): Pkg => ({ label, description: "", price: "", compare: "", active: true });

/** Creates a catalog product from the landing-page editor, with its images and price packages. */
export function CreateLandingProduct({
  categories,
  canWrite,
  onCreated,
}: {
  categories: { id: string; name: string; depth?: number }[];
  canWrite: boolean;
  onCreated: (p: PreviewProduct, defaultVariantId: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<"active" | "draft">("active");
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [track, setTrack] = useState(false);
  const [stock, setStock] = useState("0");
  const [pkgs, setPkgs] = useState<Pkg[]>([newPkg("1 Piece")]);
  const [def, setDef] = useState(0);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError("");
    try {
      for (const file of Array.from(files).slice(0, 10 - images.length)) {
        const fd = new FormData();
        fd.set("file", file);
        const r = await uploadProductImage(fd);
        if (r.error) setError(r.error);
        else if (r.path) setImages((cur) => [...cur, r.path!].slice(0, 10));
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const setPkg = (i: number, patch: Partial<Pkg>) =>
    setPkgs((cur) => cur.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const movePkg = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= pkgs.length) return;
    setPkgs((cur) => {
      const n = [...cur];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });
    setDef((cur) => (cur === i ? j : cur === j ? i : cur));
  };
  const moveImage = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    setImages((cur) => {
      const n = [...cur];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });
  };

  const submit = () =>
    start(async () => {
      setError("");
      const packages = [];
      for (const [i, p] of pkgs.entries()) {
        const price = parseTakaToPaisa(p.price);
        const compare = parseTakaToPaisa(p.compare);
        if (price === null || Number.isNaN(price))
          return setError(`Package ${i + 1}: enter a price like 500 or 499.50.`);
        if (Number.isNaN(compare)) return setError(`Package ${i + 1}: the previous price isn't a valid amount.`);
        packages.push({
          label: p.label,
          description: p.description,
          price,
          compare_at: compare,
          active: p.active,
          is_default: i === def,
        });
      }
      const r: LandingProductResult = await createLandingProduct({
        name,
        description,
        category_id: categoryId,
        status,
        images,
        track_stock: track,
        stock: Number(stock) || 0,
        packages,
      });
      if (r.error || !r.product) return setError(r.error ?? "The product couldn't be created.");
      onCreated(r.product, r.defaultVariantId ?? null);
    });

  const off = !canWrite || pending;
  return (
    <div className="space-y-4 rounded-lg border bg-secondary/20 p-3.5">
      <p className="text-xs text-muted-foreground">
        This adds a real product to your catalog. The landing page can only go live while the product is Active. The
        landing page then uses it. Prices are saved on the product&apos;s packages, so checkout, orders and analytics
        read the same numbers.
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

      <div className="space-y-2">
        <Label>Images (first one is the main image)</Label>
        <div className="flex flex-wrap gap-2">
          {images.map((path, i) => (
            <div key={path} className="relative w-20 space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(path) ?? ""} alt="" className="size-20 rounded border bg-white object-contain" />
              <div className="flex justify-between">
                <button
                  type="button"
                  aria-label="Move earlier"
                  onClick={() => moveImage(i, -1)}
                  disabled={off || i === 0}
                >
                  <ArrowUp className="size-3.5 -rotate-90" />
                </button>
                <button
                  type="button"
                  aria-label="Move later"
                  onClick={() => moveImage(i, 1)}
                  disabled={off || i === images.length - 1}
                >
                  <ArrowDown className="size-3.5 -rotate-90" />
                </button>
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => setImages((c) => c.filter((_, j) => j !== i))}
                  disabled={off}
                >
                  <X className="size-3.5 text-destructive" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => upload(e.target.files)}
          disabled={off || uploading}
        />
        {uploading ? <p className="text-xs text-muted-foreground">Uploading…</p> : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Packages and prices (৳)</Label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={off || pkgs.length >= 8}
            onClick={() => setPkgs((c) => [...c, newPkg()])}
          >
            <Plus className="mr-1 size-3.5" />
            Add package
          </Button>
        </div>
        {pkgs.map((p, i) => (
          <div key={i} className="space-y-2 rounded-lg border bg-background p-3">
            <div className="grid gap-2 sm:grid-cols-4">
              <Input
                aria-label="Package label"
                placeholder="Label (e.g. 2 Pieces)"
                value={p.label}
                onChange={(e) => setPkg(i, { label: e.target.value })}
                disabled={off}
              />
              <Input
                aria-label="Price"
                inputMode="decimal"
                placeholder="Price"
                value={p.price}
                onChange={(e) => setPkg(i, { price: e.target.value })}
                disabled={off}
              />
              <Input
                aria-label="Previous price"
                inputMode="decimal"
                placeholder="Previous price (optional)"
                value={p.compare}
                onChange={(e) => setPkg(i, { compare: e.target.value })}
                disabled={off}
              />
              <Input
                aria-label="Package note"
                placeholder="Short note (optional)"
                value={p.description}
                onChange={(e) => setPkg(i, { description: e.target.value })}
                disabled={off}
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input type="radio" name="np-default" checked={def === i} onChange={() => setDef(i)} disabled={off} />
                Pre-selected
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={p.active}
                  onChange={(e) => {
                    setPkg(i, { active: e.target.checked });
                    // The pre-selected package must be available: hand it to the first other available one.
                    if (!e.target.checked && def === i) {
                      const other = pkgs.findIndex((x, j) => j !== i && x.active);
                      if (other >= 0) setDef(other);
                    }
                  }}
                  disabled={off || (p.active && pkgs.filter((x) => x.active).length === 1)}
                  title={
                    p.active && pkgs.filter((x) => x.active).length === 1
                      ? "At least one package must be available"
                      : undefined
                  }
                />
                Available
              </label>
              <button type="button" aria-label="Move up" onClick={() => movePkg(i, -1)} disabled={off || i === 0}>
                <ArrowUp className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                onClick={() => movePkg(i, 1)}
                disabled={off || i === pkgs.length - 1}
              >
                <ArrowDown className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Remove package"
                className="text-destructive"
                disabled={off || pkgs.length === 1}
                onClick={() => {
                  setPkgs((c) => c.filter((_, j) => j !== i));
                  setDef((d) => (d === i ? 0 : d > i ? d - 1 : d));
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} disabled={off} />
          Track stock
        </label>
        {track ? (
          <Input
            aria-label="Stock per package"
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
        {pending ? "Creating…" : "Create product and use it here"}
      </Button>
    </div>
  );
}
