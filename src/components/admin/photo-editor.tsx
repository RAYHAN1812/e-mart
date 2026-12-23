"use client";
import { FlipHorizontal2, RotateCcw, RotateCw, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Modal } from "@/components/store/modal";
import { Button } from "@/components/ui/button";
import {
  drawEdit,
  isUntouched,
  largestWidth,
  MAX_TILT,
  mirrored,
  moved,
  pulled,
  resultSize,
  shownSize,
  turned,
  untouched,
  withShape,
  type Edit,
  type Size,
} from "@/lib/photo-edit";
import { canvasToPhoto } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";

/** A shape the frame can keep. `value` is width divided by height. */
export type Shape = { label: string; value: number | null };
export const SHAPES: Shape[] = [
  { label: "Free", value: null },
  { label: "Square", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "16:9", value: 16 / 9 },
];

const HANDLES = [
  ["left-0 top-0 cursor-nwse-resize", -1, -1],
  ["left-1/2 top-0 cursor-ns-resize", 0, -1],
  ["left-full top-0 cursor-nesw-resize", 1, -1],
  ["left-full top-1/2 cursor-ew-resize", 1, 0],
  ["left-full top-full cursor-nwse-resize", 1, 1],
  ["left-1/2 top-full cursor-ns-resize", 0, 1],
  ["left-0 top-full cursor-nesw-resize", -1, 1],
  ["left-0 top-1/2 cursor-ew-resize", -1, 0],
] as const;

const isMoving = async (file: File) =>
  /ANIM|avis/.test(new TextDecoder("latin1").decode(await file.slice(0, 64 * 1024).arrayBuffer()));

type Source = { file: File; bitmap: ImageBitmap };

async function open(source: File | string): Promise<Source> {
  let file = source;
  if (typeof file === "string") {
    const answer = await fetch(file);
    if (!answer.ok || !answer.headers.get("content-type")?.startsWith("image/")) throw new Error("not there");
    const blob = await answer.blob();
    file = new File([blob], "picture", { type: blob.type });
  }
  if (await isMoving(file)) throw new Error("moving");
  return { file, bitmap: await createImageBitmap(file) };
}

/**
 * Crop, turn, mirror, straighten and resize one picture. Nothing is stored here: "Use this picture" hands the finished
 * file to the caller. Works with a mouse, a finger and the keyboard.
 */
export function PhotoEditor({
  source,
  title,
  shapes = SHAPES,
  onDone,
  onClose,
}: {
  /** The picture as a file, or an address of this site. */
  source: File | string;
  title: string;
  shapes?: Shape[];
  onDone: (file: File) => void;
  onClose: () => void;
}) {
  const [picture, setPicture] = useState<Source | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let gone = false;
    let opened: Source | null = null;
    open(source).then(
      (p) => {
        opened = p;
        if (gone) p.bitmap.close();
        else setPicture(p);
      },
      (e: Error) => {
        if (gone) return;
        setError(
          e.message === "moving"
            ? "Moving pictures can't be edited here. Replace it with another one instead."
            : "This picture can't be opened. Check your connection, or replace the picture.",
        );
      },
    );
    return () => {
      gone = true;
      opened?.bitmap.close();
    };
  }, [source]);

  return (
    <Modal
      open
      onClose={onClose}
      label={title}
      backdropClassName="bg-black/70"
      className="inset-0 flex flex-col bg-background sm:inset-4 sm:rounded-xl lg:inset-x-[8%] lg:inset-y-8"
    >
      <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 grid size-10 place-items-center rounded-md hover:bg-secondary"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {picture ? (
        <Tools {...picture} shapes={shapes} onDone={onDone} onClose={onClose} />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center text-sm">
          {error ? (
            <div className="grid gap-3">
              <p role="alert" className="text-destructive">
                {error}
              </p>
              <Button type="button" variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          ) : (
            <p role="status" className="text-muted-foreground">
              Opening the picture…
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

function Tools({
  file,
  bitmap,
  shapes,
  onDone,
  onClose,
}: Source & { shapes: Shape[]; onDone: (file: File) => void; onClose: () => void }) {
  const size: Size = { w: bitmap.width, h: bitmap.height };
  const [edit, setEdit] = useState(() => untouched(size));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [width, setWidth] = useState("");
  const help = useId();
  const same = isUntouched(size, edit);
  const result = resultSize(edit);
  const change = (next: Edit) => {
    setEdit(next);
    setError("");
  };

  const finish = async () => {
    setBusy(true);
    const canvas = document.createElement("canvas");
    canvas.width = result.w;
    canvas.height = result.h;
    const pen = canvas.getContext("2d");
    if (pen) {
      pen.imageSmoothingQuality = "high";
      drawEdit(pen, bitmap, size, edit, edit.frame, result.w / edit.frame.w);
    }
    const photo = pen && (await canvasToPhoto(canvas, file).catch(() => null));
    if (photo) return onDone(photo);
    setBusy(false);
    setError("This browser couldn't save the changed picture. Choose a smaller width and try again.");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <Stage bitmap={bitmap} size={size} edit={edit} onChange={change} help={help} />
      <div className="flex max-h-[55dvh] shrink-0 flex-col border-t lg:max-h-none lg:w-84 lg:border-t-0 lg:border-l">
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-4 text-sm">
          <p id={help} className="sr-only">
            Arrow keys move the frame. Shift with an arrow key changes its size.
          </p>
          <div className="flex flex-wrap gap-2">
            <Tool label="Turn left" onClick={() => change(turned(size, edit, -1))}>
              <RotateCcw className="size-4" aria-hidden="true" />
            </Tool>
            <Tool label="Turn right" onClick={() => change(turned(size, edit, 1))}>
              <RotateCw className="size-4" aria-hidden="true" />
            </Tool>
            <Tool label="Mirror" pressed={edit.mirrored} onClick={() => change(mirrored(size, edit))}>
              <FlipHorizontal2 className="size-4" aria-hidden="true" />
            </Tool>
          </div>
          <fieldset>
            <legend className="mb-1.5 font-medium">Shape</legend>
            <div className="flex flex-wrap gap-2">
              {shapes.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={edit.shape === s.value}
                  onClick={() => change(withShape(size, edit, s.value))}
                  className={cn(
                    "h-9 rounded-md border px-3",
                    edit.shape === s.value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-1.5">
            <span className="flex justify-between">
              <span className="font-medium">Straighten</span>
              <span className="tabular text-muted-foreground">{edit.tilt}°</span>
            </span>
            <input
              type="range"
              min={-MAX_TILT}
              max={MAX_TILT}
              step={0.5}
              value={edit.tilt}
              onChange={(e) => change({ ...edit, tilt: Number(e.target.value) })}
              className="h-9 w-full accent-primary"
            />
          </label>
          <label className="grid gap-1.5">
            <span className="font-medium">Width in pixels</span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={largestWidth(edit)}
                value={width}
                placeholder={String(largestWidth(edit))}
                onChange={(e) => {
                  setWidth(e.target.value);
                  const n = Math.round(Number(e.target.value));
                  change({ ...edit, width: e.target.value && n > 0 ? n : null });
                }}
                className="h-9 w-24 rounded-md border border-input bg-background px-3"
              />
              <output className="tabular text-muted-foreground">
                Result: {result.w} × {result.h}
              </output>
            </span>
          </label>
        </div>
        <div className="grid gap-2 border-t p-4 text-sm">
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={same || busy}
              onClick={() => {
                setWidth("");
                change(untouched(size));
              }}
              className="mr-auto"
            >
              Reset
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={same || busy} onClick={finish}>
              {busy ? "Working…" : "Use this picture"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Tool({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-md border px-3 hover:bg-secondary",
        pressed && "border-primary text-primary",
      )}
    >
      {children}
      {label}
    </button>
  );
}

/** The picture with the frame over it. */
function Stage({
  bitmap,
  size,
  edit,
  onChange,
  help,
}: {
  bitmap: ImageBitmap;
  size: Size;
  edit: Edit;
  onChange: (edit: Edit) => void;
  help: string;
}) {
  const room = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [space, setSpace] = useState<Size | null>(null);
  const grip = useRef<{ x: number; y: number; from: Edit; side: { x: -1 | 0 | 1; y: -1 | 0 | 1 } | null } | null>(null);
  const all = shownSize(size, edit.turns);
  const zoom = space ? Math.min(space.w / all.w, space.h / all.h, 3) : 0;

  useEffect(() => {
    const box = room.current;
    if (!box) return;
    const watch = new ResizeObserver(() => setSpace({ w: box.clientWidth - 48, h: box.clientHeight - 48 }));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    const pen = c?.getContext("2d");
    if (!c || !pen || zoom <= 0) return;
    const dots = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(all.w * zoom * dots);
    c.height = Math.round(all.h * zoom * dots);
    drawEdit(pen, bitmap, size, edit, { x: 0, y: 0, ...all }, zoom * dots);
    // The frame moves over the picture; only these change the picture itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bitmap, edit.turns, edit.mirrored, edit.tilt, zoom]);

  const take = (e: PointerEvent, side: { x: -1 | 0 | 1; y: -1 | 0 | 1 } | null) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY, from: edit, side };
  };
  const drag = (e: PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    const dx = (e.clientX - g.x) / zoom;
    const dy = (e.clientY - g.y) / zoom;
    onChange(g.side ? pulled(size, g.from, g.side, dx, dy) : moved(size, g.from, dx, dy));
  };
  const drop = () => (grip.current = null);
  const keys = (e: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way) return;
    e.preventDefault();
    const step = Math.max(all.w, all.h) / 100;
    const [dx, dy] = [way[0] * step, way[1] * step];
    onChange(
      e.shiftKey ? pulled(size, edit, { x: way[0] ? 1 : 0, y: way[1] ? 1 : 0 }, dx, dy) : moved(size, edit, dx, dy),
    );
  };

  const at = (f: Edit["frame"]) => ({
    left: f.x * zoom,
    top: f.y * zoom,
    width: f.w * zoom,
    height: f.h * zoom,
  });
  return (
    <div ref={room} className="grid min-h-52 min-w-0 flex-1 place-items-center overflow-hidden bg-neutral-800">
      <div className="relative" style={{ width: all.w * zoom, height: all.h * zoom }}>
        <canvas ref={canvas} className="size-full" aria-hidden="true" />
        {/* Everything outside the frame is darkened. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]" style={at(edit.frame)}>
            <span className="absolute inset-x-0 top-1/3 h-1/3 border-y border-white/40" />
            <span className="absolute inset-y-0 left-1/3 w-1/3 border-x border-white/40" />
          </div>
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label={`Part to keep: ${Math.round(edit.frame.w)} by ${Math.round(edit.frame.h)} pixels`}
          aria-describedby={help}
          onKeyDown={keys}
          onPointerDown={(e) => take(e, null)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
          className="absolute cursor-move touch-none border-2 border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          style={at(edit.frame)}
        >
          {HANDLES.map(([place, x, y]) => (
            <span
              key={`${x}${y}`}
              aria-hidden="true"
              data-handle={`${x},${y}`}
              onPointerDown={(e) => take(e, { x, y })}
              className={cn("absolute grid size-9 -translate-1/2 touch-none place-items-center", place)}
            >
              <span className="size-3.5 rounded-sm border border-neutral-700 bg-white" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
