"use client";
import { ChevronDown, ChevronUp, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BANNER_POSITIONS, type LandingBanner } from "@/lib/landing/config";
import { bannerLive, currentTimeMs } from "@/lib/landing/layout";
import { mediaUrl } from "@/lib/media";
import { areaCls, fieldCls, makeId } from "./form-bits";
import { ImageField, storeImage } from "./image-field";
import { OptionalColor } from "./section-options";

const POSITION_LABEL: Record<(typeof BANNER_POSITIONS)[number], string> = {
  top: "Top of the page, above the hero",
  after_hero: "Right after the hero",
  before_order: "Just above the order form",
};

function status(b: LandingBanner, now: number): { text: string; cls: string } {
  if (!b.enabled) return { text: "Off", cls: "bg-secondary text-muted-foreground" };
  if (bannerLive(b, now)) return { text: "Live now", cls: "bg-emerald-100 text-emerald-800" };
  const start = b.starts_at ? new Date(`${b.starts_at}:00+06:00`).getTime() : NaN;
  if (!Number.isNaN(start) && now < start) return { text: "Scheduled", cls: "bg-amber-100 text-amber-900" };
  return { text: "Ended", cls: "bg-secondary text-muted-foreground" };
}

const BLANK: Omit<LandingBanner, "id"> = {
  enabled: true,
  image_path: "",
  image_w: null,
  image_h: null,
  mobile_image_path: "",
  mobile_w: null,
  mobile_h: null,
  alt: "",
  heading: "",
  description: "",
  button_label: "",
  bg_color: null,
  text_color: null,
  link_url: "",
  position: "after_hero",
  device: "all",
  starts_at: "",
  ends_at: "",
  countdown_enabled: false,
  countdown_label: "",
  countdown_starts_at: "",
  countdown_ends_at: "",
};

/** Several banners per page, each with its own position, device, link and Dhaka-time schedule. */
export function LandingBannersEditor({
  items,
  onChange,
  canWrite,
  onError,
}: {
  items: LandingBanner[];
  onChange: (items: LandingBanner[]) => void;
  canWrite: boolean;
  onError: (message: string | null) => void;
}) {
  const [now] = useState(currentTimeMs);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const patch = (i: number, p: Partial<LandingBanner>) => onChange(items.map((b, x) => (x === i ? { ...b, ...p } : b)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const add = (p: Partial<LandingBanner>) => onChange([...items, { ...BLANK, id: makeId("ban"), ...p }].slice(0, 10));
  const addImage = async (from: File | string) => {
    onError(null);
    setBusy(true);
    try {
      const r = await storeImage(from);
      if ("error" in r) return onError(r.error);
      add({ image_path: r.image.path, image_w: r.image.w, image_h: r.image.h });
      setUrl("");
    } catch {
      onError("Couldn't add that picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 text-sm ${canWrite && !busy ? "" : "pointer-events-none opacity-50"}`}
        >
          <Upload className="size-3.5" /> Upload banner
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            data-testid="banner-upload"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void addImage(file);
            }}
          />
        </label>
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Or paste an https image link"
          className="min-w-48 flex-1"
          disabled={!canWrite || busy}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void addImage(url)}
          disabled={!canWrite || busy || !url.trim()}
        >
          <Plus className="mr-1 size-3.5" /> Add link
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => add({ heading: "Special offer", bg_color: "#006B43", text_color: "#FFFFFF" })}
          disabled={!canWrite || busy || items.length >= 10}
        >
          <Plus className="mr-1 size-3.5" /> Text banner
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
          No banners. Add one to show an image at the top, after the hero, or above the order form. Times are Dhaka
          time.
        </p>
      ) : null}
      <ul className="space-y-3">
        {items.map((b, i) => {
          const st = status(b, now);
          const src = mediaUrl(b.image_path, "site-media");
          return (
            <li key={b.id} data-banner-row={b.id} className="space-y-3 rounded-lg border bg-secondary/10 p-3">
              <div className="flex flex-wrap items-center gap-3">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" className="h-14 w-24 rounded border bg-white object-contain" />
                ) : null}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.text}</span>
                <label className="ml-auto inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={b.enabled}
                    disabled={!canWrite}
                    onChange={(e) => patch(i, { enabled: e.target.checked })}
                    className="accent-primary"
                  />
                  Show
                </label>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label="Move banner up"
                    disabled={!canWrite || i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label="Move banner down"
                    disabled={!canWrite || i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8 text-destructive"
                    aria-label="Delete banner"
                    disabled={!canWrite}
                    onClick={() => onChange(items.filter((_, x) => x !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <ImageField
                  label="Banner picture"
                  value={b.image_path}
                  canWrite={canWrite}
                  onChange={(p) => patch(i, { image_path: p.path, image_w: p.w, image_h: p.h })}
                />
                <ImageField
                  label="Phone picture"
                  hint="Optional. Shown instead on phones."
                  value={b.mobile_image_path}
                  canWrite={canWrite}
                  onChange={(p) => patch(i, { mobile_image_path: p.path, mobile_w: p.w, mobile_h: p.h })}
                />
              </div>
              {!b.image_path && !b.heading ? (
                <p role="status" className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
                  Add a picture or a heading, or this banner can&apos;t be saved.
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  value={b.heading}
                  maxLength={160}
                  disabled={!canWrite}
                  placeholder="Heading (optional)"
                  aria-label="Banner heading"
                  onChange={(e) => patch(i, { heading: e.target.value })}
                />
                <Input
                  value={b.button_label}
                  maxLength={60}
                  disabled={!canWrite}
                  placeholder="Button text (optional)"
                  aria-label="Banner button text"
                  onChange={(e) => patch(i, { button_label: e.target.value })}
                />
                <textarea
                  value={b.description}
                  maxLength={400}
                  rows={2}
                  disabled={!canWrite}
                  placeholder="Description (optional)"
                  aria-label="Banner description"
                  className={`${areaCls} sm:col-span-2`}
                  onChange={(e) => patch(i, { description: e.target.value })}
                />
                {b.heading || b.description || b.button_label ? (
                  <>
                    <OptionalColor
                      id={`${b.id}-bg`}
                      label="Background colour"
                      value={b.bg_color}
                      start="#006B43"
                      disabled={!canWrite}
                      onChange={(bg_color) => patch(i, { bg_color })}
                    />
                    <OptionalColor
                      id={`${b.id}-ink`}
                      label="Text colour"
                      value={b.text_color}
                      start="#FFFFFF"
                      disabled={!canWrite}
                      onChange={(text_color) => patch(i, { text_color })}
                    />
                  </>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs">
                  Where it shows
                  <select
                    className={fieldCls}
                    disabled={!canWrite}
                    value={b.position}
                    onChange={(e) => patch(i, { position: e.target.value as LandingBanner["position"] })}
                  >
                    {BANNER_POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {POSITION_LABEL[p]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs">
                  Which screens
                  <select
                    className={fieldCls}
                    disabled={!canWrite}
                    value={b.device}
                    onChange={(e) => patch(i, { device: e.target.value as LandingBanner["device"] })}
                  >
                    <option value="all">Phones and larger screens</option>
                    <option value="mobile">Phones only</option>
                    <option value="desktop">Larger screens only</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs">
                  Starts (Dhaka time, optional)
                  <input
                    type="datetime-local"
                    className={fieldCls}
                    disabled={!canWrite}
                    value={b.starts_at}
                    aria-label="Banner start"
                    onChange={(e) => patch(i, { starts_at: e.target.value })}
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  Ends (Dhaka time, optional)
                  <input
                    type="datetime-local"
                    className={fieldCls}
                    disabled={!canWrite}
                    value={b.ends_at}
                    aria-label="Banner end"
                    onChange={(e) => patch(i, { ends_at: e.target.value })}
                  />
                </label>
                <div className="grid gap-3 rounded-md border bg-background p-3 sm:col-span-2 sm:grid-cols-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={b.countdown_enabled}
                      disabled={!canWrite}
                      aria-label="Banner countdown"
                      onChange={(e) => patch(i, { countdown_enabled: e.target.checked })}
                      className="accent-primary"
                    />
                    Show a countdown under this banner
                  </label>
                  {b.countdown_enabled ? (
                    <>
                      <label className="grid gap-1 text-xs">
                        Countdown text (optional)
                        <Input
                          value={b.countdown_label}
                          disabled={!canWrite}
                          aria-label="Banner countdown text"
                          placeholder="অফার শেষ হতে বাকি"
                          onChange={(e) => patch(i, { countdown_label: e.target.value })}
                        />
                      </label>
                      <span className="self-end text-[11px] text-muted-foreground">
                        Counts down to the time below, or to the banner end when that is empty.
                      </span>
                      <label className="grid gap-1 text-xs">
                        Show countdown from (Dhaka time, optional)
                        <input
                          type="datetime-local"
                          className={fieldCls}
                          disabled={!canWrite}
                          value={b.countdown_starts_at}
                          aria-label="Banner countdown start"
                          onChange={(e) => patch(i, { countdown_starts_at: e.target.value })}
                        />
                      </label>
                      <label className="grid gap-1 text-xs">
                        Countdown ends (Dhaka time, optional)
                        <input
                          type="datetime-local"
                          className={fieldCls}
                          disabled={!canWrite}
                          value={b.countdown_ends_at}
                          aria-label="Banner countdown end"
                          onChange={(e) => patch(i, { countdown_ends_at: e.target.value })}
                        />
                      </label>
                    </>
                  ) : null}
                </div>
                <label className="grid gap-1 text-xs">
                  Link of the banner or its button (empty: order form)
                  <Input
                    value={b.link_url}
                    disabled={!canWrite}
                    placeholder="#order, /products or https://…"
                    onChange={(e) => patch(i, { link_url: e.target.value })}
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  Image description (for screen readers)
                  <Input value={b.alt} disabled={!canWrite} onChange={(e) => patch(i, { alt: e.target.value })} />
                </label>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
