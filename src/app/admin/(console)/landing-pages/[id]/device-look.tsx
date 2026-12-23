"use client";
import { Monitor, Smartphone } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DEFAULT_DEVICE_LOOK, IMAGE_RATIOS, type DeviceLook, type LayoutSection } from "@/lib/landing/config";
import { cn } from "@/lib/utils";
import { NumberBox } from "./number-box";
import { Choice, OptionalColor } from "./section-options";

export type Device = "mobile" | "desktop";

/** The switch between the two kinds of screens. */
export function DeviceTabs({
  value,
  onChange,
  label,
}: {
  value: Device;
  onChange: (d: Device) => void;
  label: string;
}) {
  return (
    <div className="inline-flex rounded-md border bg-background p-0.5" role="group" aria-label={label}>
      {(
        [
          ["mobile", "Phone", Smartphone],
          ["desktop", "Computer", Monitor],
        ] as const
      ).map(([k, text, Icon]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={cn(
            "inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium",
            value === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" aria-hidden /> {text}
        </button>
      ))}
    </div>
  );
}

const AUTO = ["", "Automatic"] as const;
/** Sections that can show a picture or video. */
const HAS_PICTURE = new Set<LayoutSection["type"]>([
  "media",
  "showcase",
  "image",
  "box",
  "steps",
  "cards",
  "split",
  "video",
]);

/** Spacing, pictures, button and colours of one section, separately for phones and for larger screens. */
export function DeviceLookFields({
  section: s,
  name,
  canWrite,
  isHero = false,
  onChange,
}: {
  section: LayoutSection;
  name: string;
  canWrite: boolean;
  isHero?: boolean;
  onChange: (p: Partial<LayoutSection>) => void;
}) {
  const [device, setDevice] = useState<Device>("mobile");
  const off = !canWrite;
  const d = s.style[device];
  const set = (p: Partial<DeviceLook>) => onChange({ style: { ...s.style, [device]: { ...d, ...p } } });
  const num = (
    key: { [K in keyof DeviceLook]: DeviceLook[K] extends number | null ? K : never }[keyof DeviceLook],
    label: string,
    min: number,
    max: number,
  ) => (
    <NumberBox
      key={`${device}-${key}`}
      label={label}
      value={d[key] as number | null}
      min={min}
      max={max}
      disabled={off}
      onChange={(n) => set({ [key]: n })}
    />
  );
  const pick = <K extends keyof DeviceLook>(key: K, label: string, options: readonly (readonly [string, string])[]) => (
    <Choice
      label={label}
      value={(d[key] as string | null) ?? ""}
      options={[AUTO, ...options]}
      disabled={off}
      onChange={(v) => set({ [key]: v || null })}
    />
  );
  const SIDES = [
    ["left", "Left"],
    ["center", "Centre"],
    ["right", "Right"],
  ] as const;
  const other = device === "mobile" ? "desktop" : "mobile";
  const picture = !isHero && HAS_PICTURE.has(s.type);
  const button = isHero || s.type !== "order";
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border bg-background p-3">
      <legend className="px-1 text-xs font-semibold">Phone and computer design</legend>
      <div className="flex flex-wrap items-center gap-2">
        <DeviceTabs value={device} onChange={setDevice} label={`${name}: screen to design`} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 text-xs"
          disabled={off}
          onClick={() => onChange({ style: { ...s.style, [device]: { ...s.style[other] } } })}
        >
          Copy from {device === "mobile" ? "computer" : "phone"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 text-xs"
          disabled={off}
          onClick={() => onChange({ style: { ...s.style, [device]: { ...DEFAULT_DEVICE_LOOK } } })}
        >
          Reset
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Sizes are in pixels. An empty box keeps the automatic look. These win over the settings above.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {num("pad_top", "Space inside, top", 0, 240)}
        {num("pad_bottom", "Space inside, bottom", 0, 240)}
        {num("pad_side", "Space inside, sides", 0, 160)}
        {num("margin_top", "Space outside, top", 0, 240)}
        {num("margin_bottom", "Space outside, bottom", 0, 240)}
        {num("gap", "Space between parts", 0, 120)}
        {num("content_width", "Content width", 280, 1600)}
        {pick("align", "Text alignment", SIDES)}
      </div>
      {picture ? (
        <div className="grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-3">
          {num("img_width", "Picture width (%)", 10, 100)}
          {num("img_height", "Picture height", 40, 1200)}
          {pick(
            "img_ratio",
            "Picture shape",
            IMAGE_RATIOS.map((r) => [r, r.replace("/", " : ")] as const),
          )}
          {pick("img_fit", "Picture fit", [
            ["cover", "Fill, cut the edges"],
            ["contain", "Show all of it"],
          ])}
          {pick("img_position", "Picture position", [...SIDES, ["top", "Top"], ["bottom", "Bottom"]])}
        </div>
      ) : null}
      {button ? (
        <div className="grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-4">
          {pick("btn_size", "Button size", [
            ["small", "Small"],
            ["medium", "Medium"],
            ["large", "Large"],
          ])}
          {pick("btn_width", "Button width", [
            ["auto", "Like its text"],
            ["half", "Half"],
            ["full", "Full width"],
          ])}
          {pick("btn_shape", "Button shape", [
            ["square", "Square"],
            ["rounded", "Rounded"],
            ["pill", "Pill"],
          ])}
          {pick("btn_align", "Button position", SIDES)}
        </div>
      ) : null}
      <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
        <OptionalColor
          id={`${s.id}-${device}-bg`}
          label={`Background colour on ${device === "mobile" ? "phones" : "computers"}`}
          value={d.bg_color}
          start="#E8F5EE"
          disabled={off}
          onChange={(bg_color) => set({ bg_color })}
        />
        <OptionalColor
          id={`${s.id}-${device}-ink`}
          label={`Text colour on ${device === "mobile" ? "phones" : "computers"}`}
          value={d.text_color}
          start="#112018"
          disabled={off}
          onChange={(text_color) => set({ text_color })}
        />
      </div>
    </fieldset>
  );
}
