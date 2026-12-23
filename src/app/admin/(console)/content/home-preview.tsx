"use client";
import { Monitor, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/store/modal";
import { cn } from "@/lib/utils";

const SCREENS = [
  ["phone", "Phone", 390, Smartphone],
  ["computer", "Computer", 1366, Monitor],
] as const;

/** The saved draft as visitors would see it, in the width of a phone or a computer, made smaller when it doesn't fit. */
export function HomePreview({ onClose }: { onClose: () => void }) {
  const [screen, setScreen] = useState<(typeof SCREENS)[number]>(SCREENS[0]);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoom({ w: e!.contentRect.width, h: e!.contentRect.height }));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const width = screen[2];
  const scale = room.w ? Math.min(1, room.w / width) : 1;
  return (
    <Modal
      open
      onClose={onClose}
      label="Preview of the home page"
      backdropClassName="bg-black/70"
      className="inset-0 flex flex-col bg-background sm:inset-4 sm:rounded-xl"
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
        <h2 className="mr-auto font-semibold">Preview</h2>
        <div role="group" aria-label="Screen" className="flex gap-1.5">
          {SCREENS.map((s) => {
            const [key, label, , Icon] = s;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={screen === s}
                onClick={() => setScreen(s)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-md border px-3",
                  screen === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary",
                )}
              >
                <Icon className="size-4" aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="grid size-10 place-items-center rounded-md hover:bg-secondary"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-hidden bg-neutral-200">
        {room.w ? (
          <iframe
            src="/admin/home-preview"
            title={`Home page on a ${screen[1].toLowerCase()}`}
            className="mx-auto block origin-top-left border-0 bg-white"
            style={{
              width,
              height: room.h / scale,
              transform: scale < 1 ? `scale(${scale})` : undefined,
            }}
          />
        ) : null}
      </div>
    </Modal>
  );
}
