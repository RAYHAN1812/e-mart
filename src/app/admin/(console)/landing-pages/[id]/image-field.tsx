"use client";
import { Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mediaUrl } from "@/lib/media";
import { importLandingImageUrl, uploadLandingImage } from "../actions";

export type PickedImage = { path: string; w: number | null; h: number | null };

/** Reads a picture's size in the browser, so the page can keep its place while it loads. */
const measure = (src: string) =>
  new Promise<{ w: number | null; h: number | null }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || null, h: img.naturalHeight || null });
    img.onerror = () => resolve({ w: null, h: null });
    img.src = src;
  });

/** Uploads a file, or copies the picture behind an https link, into the shop's own storage. */
export async function storeImage(from: File | string): Promise<{ image: PickedImage } | { error: string }> {
  const form = new FormData();
  if (from instanceof File) form.set("file", from);
  const r = from instanceof File ? await uploadLandingImage(form) : await importLandingImageUrl(from.trim());
  if (!r.path) return { error: r.error ?? "Couldn't add that picture." };
  const src = mediaUrl(r.path, "site-media");
  const size = src ? await measure(src) : { w: null, h: null };
  return { image: { path: r.path, ...size } };
}

/** One picture: preview, upload or replace, add by link, remove. */
export function ImageField({
  label,
  value,
  onChange,
  canWrite,
  hint,
  testId,
}: {
  label: string;
  value: string;
  onChange: (image: PickedImage) => void;
  canWrite: boolean;
  hint?: string;
  testId?: string;
}) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const src = mediaUrl(value, "site-media");
  const off = !canWrite || busy;

  const take = async (from: File | string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await storeImage(from);
      if ("error" in r) return setError(r.error);
      onChange(r.image);
      setUrl("");
    } catch {
      setError("Couldn't add that picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={`${label} preview`} className="h-14 w-24 rounded border bg-white object-contain" />
        ) : null}
        <label
          className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 text-sm focus-within:ring-2 focus-within:ring-ring ${off ? "pointer-events-none opacity-50" : ""}`}
        >
          <Upload className="size-3.5" aria-hidden /> {busy ? "Adding…" : value ? "Replace" : "Upload"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            aria-label={`${label} file`}
            data-testid={testId}
            disabled={off}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void take(file);
            }}
          />
        </label>
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (url.trim()) void take(url);
          }}
          placeholder="Or paste an https picture link"
          aria-label={`${label} link`}
          className="min-w-40 flex-1"
          disabled={off}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={off || !url.trim()}
          onClick={() => void take(url)}
        >
          Add link
        </Button>
        {value ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 text-destructive"
            aria-label={`Remove ${label.toLowerCase()}`}
            disabled={off}
            onClick={() => onChange({ path: "", w: null, h: null })}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
