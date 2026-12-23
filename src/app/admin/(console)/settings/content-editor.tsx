"use client";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SLOTS, type ContentDoc, type SlotDef, type SlotValue } from "@/lib/content/slots";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { tryAction } from "@/lib/try-action";
import { whenLive } from "@/lib/when-live";
import { discardContentDraft, publishContent, saveContentDraft } from "./content-actions";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clean = (v: SlotValue): SlotValue | undefined => {
  const e = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== "" && x !== false));
  return Object.keys(e).length ? (e as SlotValue) : undefined;
};

/** Edits the website's customer-facing texts: draft, preview (desktop and mobile), publish and reset. */
export function ContentEditor({
  live,
  draft,
  versions,
  readOnly,
}: {
  live: ContentDoc;
  draft: ContentDoc | null;
  versions: string;
  readOnly: boolean;
}) {
  const [doc, setDoc] = useState<ContentDoc>(draft ?? live);
  const [saved, setSaved] = useState<ContentDoc>(draft ?? live);
  const [published, setPublished] = useState<ContentDoc>(live);
  const [view, setView] = useState<"desktop" | "mobile">("desktop");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const dirty = !same(doc, saved);
  useUnsavedWarning(dirty && !readOnly);
  const unpublished = !same(doc, published);
  const pages = useMemo(() => [...new Set(SLOTS.map((s) => s.page))], []);

  const patch = (key: string, p: Partial<SlotValue>) =>
    setDoc((cur) => {
      const next = { ...cur };
      const merged = clean({ ...cur[key], ...p });
      if (merged) next[key] = merged;
      else delete next[key];
      return next;
    });
  const run = (fn: () => Promise<{ ok?: string; error?: string }>, after?: () => void) =>
    start(async () => {
      const r: { ok?: string; error?: string } = await whenLive(await tryAction(fn()));
      setMsg(r);
      if (r.ok) after?.();
    });
  const body = JSON.stringify(doc);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-card/95 p-2 backdrop-blur">
        <span className="text-xs text-muted-foreground">
          {dirty ? "Unsaved changes" : unpublished ? "Draft saved, not published" : "Everything is published"}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <div role="group" aria-label="Preview size" className="flex rounded-md border text-xs">
            {(["desktop", "mobile"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={view === v ? "bg-primary px-2.5 py-1 text-primary-foreground" : "px-2.5 py-1"}
              >
                {v === "desktop" ? "Desktop" : "Mobile"} preview
              </button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly || pending || !dirty}
            onClick={() =>
              run(
                () => saveContentDraft(body, versions),
                () => setSaved(doc),
              )
            }
          >
            Save draft
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={readOnly || pending || !unpublished}
            onClick={() =>
              run(
                () => publishContent(body, versions),
                () => {
                  setSaved(doc);
                  setPublished(doc);
                },
              )
            }
          >
            {pending ? "Working…" : "Publish"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={readOnly || pending || same(doc, published)}
            onClick={() =>
              run(
                () => discardContentDraft(versions),
                () => {
                  setDoc(published);
                  setSaved(published);
                },
              )
            }
          >
            Discard changes
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        An empty box shows nothing on the website. Header, footer and button texts are set in their own sections above.
      </p>
      {msg.error ? (
        <p role="alert" className="text-sm text-destructive">
          {msg.error}
        </p>
      ) : null}
      {msg.ok ? (
        <p role="status" className="text-sm text-success">
          {msg.ok}
        </p>
      ) : null}

      {pages.map((page) => (
        <section key={page} className="space-y-3">
          <h3 className="text-sm font-semibold">{page}</h3>
          {SLOTS.filter((s) => s.page === page).map((def) => (
            <SlotRow
              key={def.key}
              def={def}
              value={doc[def.key]}
              view={view}
              readOnly={readOnly}
              onChange={(p) => patch(def.key, p)}
              onReset={() =>
                setDoc((c) => {
                  const n = { ...c };
                  delete n[def.key];
                  return n;
                })
              }
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function SlotRow({
  def,
  value,
  view,
  readOnly,
  onChange,
  onReset,
}: {
  def: SlotDef;
  value: SlotValue | undefined;
  view: "desktop" | "mobile";
  readOnly: boolean;
  onChange: (p: Partial<SlotValue>) => void;
  onReset: () => void;
}) {
  const shown = value?.text?.trim() || def.default;
  const hidden = value?.hidden || !shown;
  // The box holds the text visitors see. Emptying it hides the text; the standard wording never comes back by itself.
  const boxText = value?.text || (value?.hidden ? "" : def.default);
  const size = view === "desktop" ? (value?.sizeDesktop ?? value?.sizeMobile) : value?.sizeMobile;
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`slot-${def.key}`} className="text-sm font-medium">
          {def.label}
        </label>
        <button
          type="button"
          className="text-xs text-muted-foreground underline disabled:opacity-40"
          onClick={onReset}
          disabled={readOnly || !value}
        >
          Reset to default
        </button>
      </div>
      <p className="text-xs text-muted-foreground">{def.where}</p>
      <Input
        id={`slot-${def.key}`}
        value={boxText}
        maxLength={def.maxLength}
        placeholder="(empty: not shown)"
        disabled={readOnly}
        onChange={(e) => onChange({ text: e.target.value, hidden: !e.target.value.trim() })}
      />
      <label className="flex items-center gap-1.5 text-xs">
        <input
          type="checkbox"
          checked={Boolean(value?.hidden)}
          disabled={readOnly}
          onChange={(e) => onChange({ hidden: e.target.checked })}
        />
        Hide this text
      </label>
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">
          Style (optional; empty keeps the normal look)
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-5">
          <label className="space-y-1">
            Desktop size (px)
            <Input
              type="number"
              min={10}
              max={72}
              value={value?.sizeDesktop ?? ""}
              disabled={readOnly}
              onChange={(e) => onChange({ sizeDesktop: e.target.value ? Number(e.target.value) : undefined })}
            />
          </label>
          <label className="space-y-1">
            Mobile size (px)
            <Input
              type="number"
              min={10}
              max={48}
              value={value?.sizeMobile ?? ""}
              disabled={readOnly}
              onChange={(e) => onChange({ sizeMobile: e.target.value ? Number(e.target.value) : undefined })}
            />
          </label>
          <label className="space-y-1">
            Weight
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={value?.weight ?? ""}
              disabled={readOnly}
              onChange={(e) =>
                onChange({ weight: e.target.value ? (Number(e.target.value) as SlotValue["weight"]) : undefined })
              }
            >
              <option value="">Normal look</option>
              <option value="400">Regular</option>
              <option value="500">Medium</option>
              <option value="600">Semi-bold</option>
              <option value="700">Bold</option>
            </select>
          </label>
          <label className="space-y-1">
            Colour
            <span className="flex gap-1">
              <input
                type="color"
                aria-label="Text colour"
                className="h-9 w-10 rounded border"
                value={value?.color ?? "#1a1a1a"}
                disabled={readOnly}
                onChange={(e) => onChange({ color: e.target.value })}
              />
              <button
                type="button"
                className="text-xs underline"
                disabled={readOnly || !value?.color}
                onClick={() => onChange({ color: undefined })}
              >
                Clear
              </button>
            </span>
          </label>
          <label className="space-y-1">
            Alignment
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={value?.align ?? ""}
              disabled={readOnly}
              onChange={(e) => onChange({ align: (e.target.value || undefined) as SlotValue["align"] })}
            >
              <option value="">Normal look</option>
              <option value="left">Left</option>
              <option value="center">Centre</option>
              <option value="right">Right</option>
            </select>
          </label>
        </div>
      </details>
      <div className={view === "mobile" ? "max-w-[360px]" : ""}>
        <p className="mb-1 text-[11px] text-muted-foreground uppercase">Preview ({view})</p>
        <div className="rounded-md border bg-background p-3">
          {hidden ? (
            <span className="text-xs text-muted-foreground">Hidden on the website.</span>
          ) : (
            <p
              style={{
                fontSize: size ? `${size}px` : undefined,
                fontWeight: value?.weight,
                color: value?.color,
                textAlign: value?.align,
              }}
            >
              {shown}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
