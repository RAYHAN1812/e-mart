"use client";
import { Crop, ImagePlus, Link2, Trash2, Undo2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { MEDIA_AREAS, type MediaArea } from "@/lib/media-areas";
import { editorSource, PICTURE_FILES, uploadPicture, type Uploaded, type UploadStep } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";
import { PhotoEditor, type Shape } from "./photo-editor";
import { UploadState } from "./upload-state";

export type FieldPicture = { path: string; width: number | null; height: number | null };

/** True while a picture in this part of the page is on its way. Ask before saving, or it would be left out. */
export const stillUploading = (part: ParentNode | null) => !!part?.querySelector("[data-uploading]");
export const WAIT_FOR_PICTURE = "A picture is still on its way. Wait until it is there, then try again.";

const small = "h-9 gap-1.5 px-2.5 text-xs";

/**
 * One picture of the shop: upload, drop, bring in by link, replace, crop and turn, remove, and take the last change back.
 * The file goes to the shop's storage at once; the form it belongs to decides when it is used.
 */
export function PictureField({
  label,
  hint,
  area,
  value,
  onChange,
  onUploaded,
  shapes,
  fallback,
  uploadLabel = "Upload",
  disabled = false,
  testId,
  className,
}: {
  label: string;
  hint?: string;
  area: MediaArea;
  /** A stored picture, a file of this site ("/…"), an https address, or nothing. */
  value: string;
  onChange: (picture: FieldPicture) => void;
  /** Called with every file that was stored, so files that aren't used in the end can be deleted. */
  onUploaded?: (path: string) => void;
  /** Shapes the editor offers for this place. */
  shapes?: Shape[];
  /** What the shop shows while there is no picture. */
  fallback?: string;
  uploadLabel?: string;
  disabled?: boolean;
  testId?: string;
  className?: string;
}) {
  const [job, setJob] = useState<{ from: File | string; step: UploadStep | null; error?: string } | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  const [editing, setEditing] = useState<File | string | null>(null);
  const [link, setLink] = useState("");
  const [over, setOver] = useState(false);
  /** The file as it was chosen, so editing starts from the best quality. */
  const original = useRef<{ path: string; file: File } | null>(null);
  const leaving = useRef<AbortController | null>(null);
  // An upload takes seconds, and the form may have changed in the meantime.
  const now = useRef({ value, onChange });
  useEffect(() => {
    now.current = { value, onChange };
  });
  // Also runs when the page is left but stays in memory.
  useLayoutEffect(() => {
    const stop = new AbortController();
    leaving.current = stop;
    return () => {
      stop.abort();
      setJob(null);
      setEditing(null);
    };
  }, []);

  const busy = !!job && !job.error;
  const off = disabled || busy;
  const src = mediaUrl(value, MEDIA_AREAS[area].bucket) ?? fallback;

  const set = (next: FieldPicture) => {
    if (next.path === now.current.value) return;
    setBefore(now.current.value);
    now.current.onChange(next);
  };
  const take = async (from: File | string, then?: (stored: Uploaded) => void) => {
    const signal = leaving.current?.signal;
    setJob({ from, step: null });
    const r = await uploadPicture(from, area, (step) => setJob({ from, step }), signal);
    if (signal?.aborted) return;
    if ("error" in r) return setJob({ from, step: null, error: r.error });
    setJob(null);
    setLink("");
    onUploaded?.(r.path);
    if (from instanceof File) original.current = { path: r.path, file: from };
    set({ path: r.path, width: r.width, height: r.height });
    then?.(r);
  };
  const edit = () => {
    // A picture on another site has to come to the shop's storage before it can be changed.
    if (value.startsWith("http")) void take(value, (stored) => setEditing(editorSource(stored.path, area)));
    else setEditing(original.current?.path === value ? original.current.file : editorSource(value, area));
  };

  return (
    <div
      role="group"
      aria-label={label}
      data-uploading={busy ? "" : undefined}
      className={cn(
        "min-w-0 space-y-2 rounded-md text-sm",
        over && "outline-2 outline-offset-4 outline-primary",
        className,
      )}
      onDragOver={(e) => {
        if (off || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        if (off || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) void take(file);
      }}
    >
      <p className="font-medium">{label}</p>
      <div className="flex flex-wrap items-start gap-3">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- shows the stored file itself, before it is published
          <img
            src={src}
            alt={`${label} preview`}
            className="h-20 max-w-44 min-w-20 rounded-md border bg-white object-contain"
          />
        ) : null}
        {job ? (
          <UploadState
            name={typeof job.from === "string" ? "The picture" : job.from.name}
            step={job.step}
            error={job.error}
            onRetry={() => void take(job.from)}
            onDismiss={() => setJob(null)}
          />
        ) : (
          <div className="flex min-w-0 flex-1 basis-40 flex-wrap gap-1.5">
            <label
              className={cn(
                "inline-flex cursor-pointer items-center rounded-md border border-input bg-background font-medium focus-within:ring-2 focus-within:ring-ring hover:bg-secondary",
                small,
                off && "pointer-events-none opacity-50",
              )}
            >
              <ImagePlus className="size-3.5" aria-hidden="true" /> {value ? "Replace" : uploadLabel}
              <input
                type="file"
                accept={PICTURE_FILES}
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
            {value ? (
              <Button type="button" variant="outline" className={small} disabled={off} onClick={edit}>
                <Crop className="size-3.5" aria-hidden="true" /> Edit
              </Button>
            ) : null}
            {before !== null && before !== value ? (
              <Button
                type="button"
                variant="outline"
                className={small}
                disabled={off}
                onClick={() => {
                  onChange({ path: before, width: null, height: null });
                  setBefore(null);
                }}
              >
                <Undo2 className="size-3.5" aria-hidden="true" /> Undo
              </Button>
            ) : null}
            {value ? (
              <Button
                type="button"
                variant="outline"
                className={cn(small, "text-destructive")}
                aria-label={`Remove ${label.toLowerCase()}`}
                disabled={off}
                onClick={() => set({ path: "", width: null, height: null })}
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Remove
              </Button>
            ) : null}
          </div>
        )}
      </div>
      <div className="flex gap-1.5">
        <input
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (link.trim()) void take(link.trim());
          }}
          placeholder="Or paste an https picture link"
          aria-label={`${label} link`}
          disabled={off}
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 disabled:opacity-60"
        />
        <Button
          type="button"
          variant="outline"
          className={small}
          disabled={off || !link.trim()}
          onClick={() => void take(link.trim())}
        >
          <Link2 className="size-3.5" aria-hidden="true" /> Add link
        </Button>
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {editing ? (
        <PhotoEditor
          title={`Edit ${label.toLowerCase()}`}
          source={editing}
          shapes={shapes}
          onClose={() => setEditing(null)}
          onDone={(file) => {
            setEditing(null);
            void take(file);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * The same box as a field of an ordinary form. `name` carries the stored picture, `uploaded` every file that was stored on
 * the way, so the action can delete the ones that weren't chosen.
 */
export function PictureInput({
  name,
  value: saved,
  ...box
}: { name: string; value: string | null } & Omit<
  ComponentProps<typeof PictureField>,
  "value" | "onChange" | "onUploaded"
>) {
  const [value, setValue] = useState(saved ?? "");
  const [seen, setSeen] = useState(saved);
  const [uploaded, setUploaded] = useState<string[]>([]);
  // The saved picture changed, here or by someone else: follow it, unless another one was chosen meanwhile.
  if (seen !== saved) {
    setSeen(saved);
    if (value === (seen ?? "")) setValue(saved ?? "");
  }
  return (
    <>
      <input type="hidden" name={name} value={value} readOnly />
      {uploaded.map((path) => (
        <input key={path} type="hidden" name="uploaded" value={path} readOnly />
      ))}
      <PictureField
        key={saved}
        value={value}
        onChange={(p) => setValue(p.path)}
        onUploaded={(path) => setUploaded((all) => (all.includes(path) ? all : [...all, path]))}
        {...box}
      />
    </>
  );
}
