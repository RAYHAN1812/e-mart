"use client";
import { ChevronDown, ChevronUp, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { RichTextEditor } from "@/components/landing/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BUILTIN_SECTIONS, type LandingConfig, type LayoutSection, type SectionType } from "@/lib/landing/config";
import { resolveLayout, SECTION_LABELS, SHOW_FLAG, sectionOn } from "@/lib/landing/layout";
import { mediaUrl } from "@/lib/media";
import { uploadLandingImage } from "../actions";
import { fieldCls, makeId } from "./form-bits";

type Builtin = (typeof BUILTIN_SECTIONS)[number];
const isBuiltin = (t: SectionType): t is Builtin => (BUILTIN_SECTIONS as readonly string[]).includes(t);

const blank = (type: SectionType, id = makeId(type)): LayoutSection => ({
  id,
  type,
  enabled: true,
  title: "",
  body_html: "",
  image_path: "",
  image_alt: "",
  button_label: "",
  button_url: "",
});

/**
 * Add, edit, delete, turn on or off, and reorder the sections under the hero. The order form can move but cannot be
 * removed or turned off. Turning a built-in section on or off also updates its older visibility switch.
 */
export function LandingLayoutEditor({
  config,
  onChange,
  canWrite,
  onError,
}: {
  config: LandingConfig;
  onChange: (next: { sections: LayoutSection[]; show: Partial<LandingConfig["sections"]> }) => void;
  canWrite: boolean;
  onError: (message: string | null) => void;
}) {
  const list = resolveLayout(config);
  const [adding, setAdding] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const commit = (sections: LayoutSection[], show: Partial<LandingConfig["sections"]> = {}) =>
    onChange({ sections, show });
  const patch = (i: number, p: Partial<LayoutSection>) => {
    const s = list[i]!;
    const show: Partial<LandingConfig["sections"]> =
      "enabled" in p && isBuiltin(s.type) ? { [SHOW_FLAG[s.type]]: Boolean(p.enabled) } : {};
    commit(
      list.map((x, k) => (k === i ? { ...x, ...p } : x)),
      show,
    );
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j]!, next[i]!];
    commit(next);
  };
  const remove = (i: number) => {
    const s = list[i]!;
    commit(
      list.filter((_, k) => k !== i),
      isBuiltin(s.type) ? { [SHOW_FLAG[s.type]]: false } : {},
    );
  };
  const present = new Set(list.map((s) => s.type));
  const addable: SectionType[] = [...BUILTIN_SECTIONS.filter((t) => !present.has(t)), "text", "image"];
  const add = () => {
    if (!adding) return;
    const t = adding as SectionType;
    const section = blank(t, isBuiltin(t) ? t : undefined);
    commit([...list, section].slice(0, 24), isBuiltin(t) ? { [SHOW_FLAG[t]]: true } : {});
    setAdding("");
  };
  const upload = async (i: number, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    onError(null);
    setBusyId(list[i]!.id);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await uploadLandingImage(fd);
      if (r.path) patch(i, { image_path: r.path });
      else onError(r.error ?? "Upload failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        The hero always comes first. Sections below it show in this order. A section with nothing to show (for example
        no FAQs) stays hidden even when it is on.
      </p>
      <ol className="space-y-2">
        {list.map((s, i) => {
          const custom = s.type === "text" || s.type === "image";
          const required = s.type === "order";
          return (
            <li key={s.id} data-section={s.type} className="space-y-3 rounded-lg border bg-secondary/10 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{SECTION_LABELS[s.type]}</span>
                {custom && s.title ? <span className="text-xs text-muted-foreground">“{s.title}”</span> : null}
                <label className="ml-auto inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={required ? true : sectionOn(config, s)}
                    disabled={!canWrite || required}
                    aria-label={`Show ${SECTION_LABELS[s.type]}`}
                    onChange={(e) => patch(i, { enabled: e.target.checked })}
                    className="accent-primary"
                  />
                  {required ? "Always on" : "Show"}
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label={`Move ${SECTION_LABELS[s.type]} up`}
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
                  aria-label={`Move ${SECTION_LABELS[s.type]} down`}
                  disabled={!canWrite || i === list.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown className="size-4" />
                </Button>
                {required ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8 text-destructive"
                    aria-label={`Delete ${SECTION_LABELS[s.type]}`}
                    disabled={!canWrite}
                    onClick={() => remove(i)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              {s.type === "text" ? (
                <div className="space-y-2">
                  <Input
                    value={s.title}
                    placeholder="Heading (optional)"
                    disabled={!canWrite}
                    aria-label="Custom section heading"
                    onChange={(e) => patch(i, { title: e.target.value })}
                  />
                  <RichTextEditor
                    id={`sec-${s.id}-body`}
                    value={s.body_html}
                    onChange={(html) => patch(i, { body_html: html })}
                    placeholder="Text for this section"
                    disabled={!canWrite}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={s.button_label}
                      placeholder="Button text (optional)"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_label: e.target.value })}
                    />
                    <Input
                      value={s.button_url}
                      placeholder="#order, /products or https://…"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_url: e.target.value })}
                    />
                  </div>
                </div>
              ) : null}
              {s.type === "image" ? (
                <div className="flex flex-wrap items-start gap-3">
                  {s.image_path && mediaUrl(s.image_path, "site-media") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mediaUrl(s.image_path, "site-media")!}
                      alt=""
                      className="h-20 w-32 rounded border bg-white object-contain"
                    />
                  ) : null}
                  <div className="min-w-48 flex-1 space-y-2">
                    <label
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 text-sm ${canWrite && busyId !== s.id ? "" : "pointer-events-none opacity-50"}`}
                    >
                      <Upload className="size-3.5" /> {s.image_path ? "Replace image" : "Upload image"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        data-testid={`section-upload-${s.id}`}
                        onChange={(e) => {
                          void upload(i, e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <Input
                      value={s.image_alt}
                      placeholder="Image description (for screen readers)"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { image_alt: e.target.value })}
                    />
                    <Input
                      value={s.button_url}
                      placeholder="Link when tapped (optional)"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_url: e.target.value })}
                    />
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3">
        <select
          className={`${fieldCls} max-w-xs`}
          disabled={!canWrite}
          value={adding}
          aria-label="Section to add"
          onChange={(e) => setAdding(e.target.value)}
        >
          <option value="">Add a section…</option>
          {addable.map((t) => (
            <option key={t} value={t}>
              {SECTION_LABELS[t]}
            </option>
          ))}
        </select>
        <Button type="button" variant="secondary" size="sm" disabled={!canWrite || !adding} onClick={add}>
          <Plus className="mr-1 size-3.5" /> Add
        </Button>
      </div>
    </div>
  );
}
