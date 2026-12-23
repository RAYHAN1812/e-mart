"use client";
import {
  ArrowLeft,
  ArrowRight,
  Crop,
  GripVertical,
  ImagePlus,
  Link2,
  RefreshCw,
  Star,
  Trash2,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EditableProduct } from "@/lib/admin/catalog";
import { MAX_PICTURES, type PictureInput } from "@/lib/admin/product-validation";
import { mediaUrl } from "@/lib/media";
import { PICTURE_FILES, uploadPicture, type UploadStep } from "@/lib/photo-upload";
import { reordered, useReorder } from "@/lib/use-reorder";
import { cn } from "@/lib/utils";
import { PhotoEditor } from "./photo-editor";

type File_ = Pick<Picture, "storage_path" | "width" | "height">;
export type Picture = {
  /** Stays the same while the picture is moved, edited or replaced. */
  key: string;
  /** Its row in the database, once saved. */
  id?: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  alt: string;
  caption: string;
  description: string;
  /** The file it was saved with, to go back to. */
  saved?: File_;
};
type Update = (change: (list: Picture[]) => Picture[]) => void;

export const picturesOf = (product: Pick<EditableProduct, "images"> | null): Picture[] =>
  (product?.images ?? []).map(({ id, storage_path, width, height, ...texts }) => {
    const file = { storage_path, width, height };
    return { key: id, id, ...file, ...texts, saved: file };
  });
export const pictureInput = ({ key: _key, saved: _saved, ...p }: Picture): PictureInput => p;

/** One picture on its way to the shop's storage: a new one, or the new file of the picture `target`. */
type Job = {
  key: string;
  name: string;
  from: File | string;
  target?: string;
  /** Open the editor when it has arrived. */
  thenEdit?: boolean;
  /** The chosen file, to look at while it is on its way. */
  preview?: string;
  step: UploadStep | null;
  error?: string;
};

/** What the editor opens: the file as it was chosen, or else the stored one through this site's own address. */
const sourceOf = (path: string, originals: Map<string, File>) =>
  originals.get(path) ?? (path.startsWith("/") ? path : `/admin/media?area=product&path=${encodeURIComponent(path)}`);

const stepText = (step: UploadStep | null) =>
  step === null
    ? "Waiting…"
    : step === "preparing"
      ? "Preparing…"
      : step === "checking"
        ? "Checking…"
        : `Uploading ${step}%`;

/**
 * The pictures of one product: add several at once, drop them on the page, bring one in by its link, crop, replace, put in
 * order, describe and delete. Files go to the shop's storage at once; the product shows them after it is saved.
 */
export function ProductPictures({
  pictures,
  onChange,
  onUploaded,
  onBusy,
}: {
  pictures: Picture[];
  onChange: Update;
  /** Called with every file that was stored, so files that aren't used in the end can be deleted. */
  onUploaded: (path: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [editing, setEditing] = useState<{ key: string; source: File | string } | null>(null);
  const [link, setLink] = useState("");
  const [over, setOver] = useState(false);
  const list = useRef(pictures);
  const queue = useRef(Promise.resolve());
  const leaving = useRef<AbortController | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  /** The files as they were chosen, so editing starts from the best quality and needs no download. */
  const originals = useRef(new Map<string, File>());
  const reorder = useReorder((from, to) => {
    onChange((l) => reordered(l, from, to));
    setMessage({ text: `Picture ${from + 1} is now number ${to + 1}. Save the product to keep this order.` });
  });
  const busy = jobs.some((j) => !j.error);

  useEffect(() => {
    list.current = pictures;
  }, [pictures]);
  useEffect(() => onBusy(busy), [busy, onBusy]);
  useEffect(() => {
    const stop = new AbortController();
    leaving.current = stop;
    // A picture dropped next to the box would open in the tab and take the unsaved product with it.
    const keep = (e: DragEvent) => e.dataTransfer?.types.includes("Files") && e.preventDefault();
    window.addEventListener("dragover", keep);
    window.addEventListener("drop", keep);
    return () => {
      stop.abort();
      window.removeEventListener("dragover", keep);
      window.removeEventListener("drop", keep);
    };
  }, []);

  // The page stays in memory after leaving it: no old message and no open editor on return.
  useLayoutEffect(
    () => () => {
      setMessage(null);
      setEditing(null);
    },
    [],
  );

  const patchJob = (key: string, change: Partial<Job>) =>
    setJobs((all) => all.map((j) => (j.key === key ? { ...j, ...change } : j)));

  const drop = useCallback((job: Job) => {
    if (job.preview) URL.revokeObjectURL(job.preview);
    setJobs((all) => all.filter((j) => j.key !== job.key));
  }, []);
  const run = useCallback(
    async (job: Job) => {
      const r = await uploadPicture(
        job.from,
        "product",
        (step) => patchJob(job.key, { step }),
        leaving.current?.signal,
      );
      if ("error" in r) return patchJob(job.key, { step: null, error: r.error });
      drop(job);
      onUploaded(r.path);
      if (job.from instanceof File) originals.current.set(r.path, job.from);
      const file: File_ = { storage_path: r.path, width: r.width, height: r.height };
      const twin = list.current.findIndex((p) => p.storage_path === r.path && p.key !== job.target);
      if (twin >= 0)
        return setMessage({ text: `“${job.name}” is already in the list, as picture ${twin + 1}.`, bad: true });
      const target = list.current.find((p) => p.key === job.target);
      if (job.target && !target) return;
      if (target) {
        onChange((l) => l.map((p) => (p.key === target.key ? { ...p, ...file } : p)));
        if (job.thenEdit) setEditing({ key: target.key, source: sourceOf(r.path, originals.current) });
        else setMessage({ text: "Picture changed. Save the product to show it in the shop." });
      } else {
        const added: Picture = { key: job.key, ...file, alt: "", caption: "", description: "" };
        list.current = [...list.current, added];
        onChange((l) => [...l, added]);
        setMessage({ text: "Picture added. Save the product to show it in the shop." });
      }
    },
    [onChange, onUploaded, drop],
  );

  /** One after the other, so the pictures keep the order they were chosen in. */
  const send = (more: Omit<Job, "key" | "step">[]) => {
    const fresh = more.map((j): Job => {
      const preview = j.from instanceof File ? URL.createObjectURL(j.from) : undefined;
      return { ...j, key: crypto.randomUUID(), step: null, preview };
    });
    setMessage(null);
    setJobs((all) => [...all, ...fresh]);
    for (const job of fresh) queue.current = queue.current.then(() => run(job));
  };
  const add = (from: (File | string)[]) => {
    const room = MAX_PICTURES - pictures.length - jobs.filter((j) => !j.target).length;
    send(
      from.slice(0, Math.max(0, room)).map((f) => ({ from: f, name: typeof f === "string" ? "The picture" : f.name })),
    );
    if (from.length > room)
      setMessage({
        text: `A product can have ${MAX_PICTURES} pictures. ${from.length - Math.max(0, room)} of these ${from.length === 1 ? "was" : "were"} not added.`,
        bad: true,
      });
  };
  const take = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length) add(files);
  };
  useEffect(() => {
    // Pictures that were chosen while the page was still starting up.
    if (chooser.current) take(chooser.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the start
  }, []);
  const retry = (job: Job) => {
    patchJob(job.key, { error: undefined, step: null });
    queue.current = queue.current.then(() => run(job));
  };
  const edit = (p: Picture) => {
    // A picture that still lives on another site has to come to the shop's storage before it can be changed.
    if (p.storage_path.startsWith("http"))
      send([{ from: p.storage_path, name: "The picture", target: p.key, thenEdit: true }]);
    else setEditing({ key: p.key, source: sourceOf(p.storage_path, originals.current) });
  };

  const fresh = jobs.filter((j) => !j.target);
  return (
    <div
      className="space-y-3"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        if (e.dataTransfer.files.length) add([...e.dataTransfer.files]);
      }}
    >
      {pictures.length || fresh.length ? (
        <ol className="grid items-start gap-3 sm:grid-cols-2" aria-label="Product pictures">
          {pictures.map((p, i) => (
            <PictureCard
              key={p.key}
              picture={p}
              index={i}
              count={pictures.length}
              job={jobs.find((j) => j.target === p.key)}
              reorder={reorder}
              onText={(change) => onChange((l) => l.map((x) => (x.key === p.key ? { ...x, ...change } : x)))}
              onMove={(to) => {
                onChange((l) => reordered(l, i, to));
                setMessage({
                  text:
                    to === 0
                      ? `Picture ${i + 1} is now the main picture. Save the product to keep it.`
                      : `Picture ${i + 1} is now number ${to + 1}. Save the product to keep this order.`,
                });
              }}
              onEdit={() => edit(p)}
              onReplace={(file) => send([{ from: file, name: file.name, target: p.key }])}
              onUndo={() => {
                onChange((l) => l.map((x) => (x.key === p.key && x.saved ? { ...x, ...x.saved } : x)));
                setMessage({ text: "The old picture is back." });
              }}
              onDelete={() => {
                onChange((l) => l.filter((x) => x.key !== p.key));
                setMessage({ text: `Picture ${i + 1} is off the list. Save the product to delete it for good.` });
              }}
              onRetry={retry}
              onDrop={drop}
            />
          ))}
          {fresh.map((j) => (
            <li key={j.key} className="flex gap-3 rounded-md border border-dashed p-3 text-sm">
              <div
                aria-hidden="true"
                className="aspect-square w-24 shrink-0 self-start rounded-md border bg-white bg-contain bg-center bg-no-repeat"
                style={j.preview ? { backgroundImage: `url(${j.preview})` } : undefined}
              />
              <JobState job={j} onRetry={retry} onDrop={drop} />
            </li>
          ))}
        </ol>
      ) : null}

      <div
        className={cn(
          "grid gap-3 rounded-md border-2 border-dashed p-4 text-sm",
          over ? "border-primary bg-primary/5" : "border-input",
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 font-medium text-primary-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 hover:bg-primary/90">
            <ImagePlus className="size-4" aria-hidden="true" /> Add pictures
            <input
              ref={chooser}
              type="file"
              multiple
              accept={PICTURE_FILES}
              className="sr-only"
              onChange={(e) => take(e.target)}
            />
          </label>
          <span className="text-muted-foreground">
            {over ? "Let go to add them." : "Several at once is fine. On a computer you can also drop them here."}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (link.trim()) add([link.trim()]);
              setLink("");
            }}
            placeholder="Or paste the https link of a picture"
            aria-label="Picture link"
            className="h-9 min-w-0 flex-1 basis-56 rounded-md border border-input bg-background px-3"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            disabled={!link.trim()}
            onClick={() => {
              add([link.trim()]);
              setLink("");
            }}
          >
            <Link2 aria-hidden="true" /> Add link
          </Button>
        </div>
      </div>
      <p
        role={message?.bad ? "alert" : "status"}
        className={cn("min-h-5 text-sm", message?.bad ? "text-destructive" : "text-muted-foreground")}
      >
        {busy ? `Adding ${jobs.filter((j) => !j.error).length} …` : message?.text}
      </p>
      {editing ? (
        <PhotoEditor
          title="Edit picture"
          source={editing.source}
          onClose={() => setEditing(null)}
          onDone={(file) => {
            send([{ from: file, name: "The changed picture", target: editing.key }]);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function JobState({ job, onRetry, onDrop }: { job: Job; onRetry: (j: Job) => void; onDrop: (j: Job) => void }) {
  return job.error ? (
    <div role="alert" className="min-w-0 flex-1 space-y-2">
      <p className="truncate font-medium">{job.name}</p>
      <p className="text-destructive">{job.error}</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => onRetry(job)}>
          Try again
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onDrop(job)}>
          Dismiss
        </Button>
      </div>
    </div>
  ) : (
    <div className="min-w-0 flex-1 space-y-1.5">
      <p className="truncate">{job.name}</p>
      <progress
        max={100}
        value={typeof job.step === "number" ? job.step : job.step === "checking" ? 100 : 0}
        aria-label={`Upload of ${job.name}`}
        className="h-1.5 w-full accent-primary"
      />
      <p className="text-xs text-muted-foreground">{stepText(job.step)}</p>
    </div>
  );
}

const iconButton =
  "grid size-9 place-items-center rounded-md border hover:bg-secondary disabled:pointer-events-none disabled:opacity-30";
const textButton =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-secondary disabled:pointer-events-none disabled:opacity-40";
const box = "w-full rounded-md border border-input bg-background px-2.5 text-sm";

function PictureCard({
  picture: p,
  index: i,
  count,
  job,
  reorder,
  onText,
  onMove,
  onEdit,
  onReplace,
  onUndo,
  onDelete,
  onRetry,
  onDrop,
}: {
  picture: Picture;
  index: number;
  count: number;
  job?: Job;
  reorder: ReturnType<typeof useReorder>;
  onText: (change: Partial<Pick<Picture, "alt" | "caption" | "description">>) => void;
  onMove: (to: number) => void;
  onEdit: () => void;
  onReplace: (file: File) => void;
  onUndo: () => void;
  onDelete: () => void;
  onRetry: (j: Job) => void;
  onDrop: (j: Job) => void;
}) {
  const [asking, setAsking] = useState(false);
  const n = i + 1;
  const src = mediaUrl(p.storage_path);
  const locked = !!job && !job.error;
  const words = [p.alt, p.caption, p.description].filter((t) => t.trim()).length;
  const { drag } = reorder;
  return (
    <li
      {...reorder.item(i)}
      className={cn(
        "flex flex-wrap gap-3 rounded-md border bg-card p-3 text-sm",
        drag?.from === i && "shadow-lg",
        drag && drag.to === i && drag.from !== i && "border-primary ring-2 ring-primary",
      )}
    >
      <div className="w-24 shrink-0 space-y-1.5">
        <div className="relative aspect-square overflow-hidden rounded-md border bg-white">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- shows the stored file itself, before it is published
            <img src={src} alt={p.alt || `Picture ${n}`} className="size-full object-contain" draggable={false} />
          ) : null}
          {i === 0 ? (
            <span className="absolute top-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">
              Main
            </span>
          ) : null}
        </div>
        <p className="tabular text-center text-[11px] text-muted-foreground">
          {p.width && p.height ? `${p.width} × ${p.height}` : `Picture ${n}`}
        </p>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        {job ? <JobState job={job} onRetry={onRetry} onDrop={onDrop} /> : null}
        {asking ? (
          <div role="alertdialog" aria-label={`Delete picture ${n}`} className="space-y-2">
            <p>Delete this picture?</p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="destructive" onClick={onDelete}>
                Delete
              </Button>
              <Button type="button" size="sm" variant="outline" autoFocus onClick={() => setAsking(false)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                {...reorder.handle(i)}
                className={cn(iconButton, "cursor-grab active:cursor-grabbing")}
                aria-label={`Drag picture ${n} to another place`}
                title="Drag to another place"
                disabled={count < 2}
              >
                <GripVertical className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={iconButton}
                disabled={i === 0}
                onClick={() => onMove(i - 1)}
                aria-label={`Move picture ${n} earlier`}
                title="Move earlier"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={iconButton}
                disabled={i === count - 1}
                onClick={() => onMove(i + 1)}
                aria-label={`Move picture ${n} later`}
                title="Move later"
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              {i > 0 ? (
                <button type="button" className={textButton} onClick={() => onMove(0)}>
                  <Star className="size-3.5" aria-hidden="true" /> Make main
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={textButton} disabled={locked} onClick={onEdit}>
                <Crop className="size-3.5" aria-hidden="true" /> Edit
              </button>
              <label
                className={cn(
                  textButton,
                  "cursor-pointer focus-within:ring-2 focus-within:ring-ring",
                  locked && "pointer-events-none opacity-40",
                )}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" /> Replace
                <input
                  type="file"
                  accept={PICTURE_FILES}
                  className="sr-only"
                  aria-label={`Replace picture ${n}`}
                  disabled={locked}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) onReplace(file);
                  }}
                />
              </label>
              {p.saved && p.saved.storage_path !== p.storage_path && !locked ? (
                <button type="button" className={textButton} onClick={onUndo}>
                  <Undo2 className="size-3.5" aria-hidden="true" /> Undo
                </button>
              ) : null}
              <button
                type="button"
                className={cn(textButton, "text-destructive")}
                disabled={locked}
                onClick={() => setAsking(true)}
                aria-label={`Delete picture ${n}`}
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Delete
              </button>
            </div>
          </>
        )}
      </div>
      <details className="basis-full">
        <summary className="cursor-pointer text-xs font-medium text-primary">
          Texts {words ? `(${words} of 3 filled in)` : "(none yet)"}
        </summary>
        <div className="mt-2 grid gap-2 text-xs text-muted-foreground">
          <label className="grid gap-1">
            Alt text, for screen readers and Google
            <input
              value={p.alt}
              maxLength={200}
              onChange={(e) => onText({ alt: e.target.value })}
              placeholder="Empty: the product name is used"
              aria-label={`Alt text for picture ${n}`}
              className={cn(box, "h-9 text-foreground")}
            />
          </label>
          <label className="grid gap-1">
            Caption, shown under the picture
            <input
              value={p.caption}
              maxLength={160}
              onChange={(e) => onText({ caption: e.target.value })}
              aria-label={`Caption for picture ${n}`}
              className={cn(box, "h-9 text-foreground")}
            />
          </label>
          <label className="grid gap-1">
            Description, shown under the caption
            <textarea
              value={p.description}
              maxLength={600}
              rows={2}
              onChange={(e) => onText({ description: e.target.value })}
              aria-label={`Description for picture ${n}`}
              className={cn(box, "py-1.5 text-foreground")}
            />
          </label>
        </div>
      </details>
    </li>
  );
}
