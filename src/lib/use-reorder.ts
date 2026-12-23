"use client";
import { useRef, useState, type CSSProperties, type PointerEvent as Press } from "react";

type Drag = { from: number; to: number; x: number; y: number };

/**
 * Changing the order of a list or grid by dragging, with a mouse, a pen or a finger. Spread `handle(i)` on the part to
 * drag and `item(i)` on the row itself. The list only changes when it is dropped; Escape cancels. Dragging can't be done
 * with a keyboard, so offer buttons for the same thing next to it.
 */
export function useReorder(onMove: (from: number, to: number) => void) {
  const items = useRef(new Map<number, HTMLElement>());
  const [drag, setDrag] = useState<Drag | null>(null);

  const start = (from: number, press: Press) => {
    const own = items.current.get(from);
    if (press.button !== 0 || !own) return;
    press.preventDefault();
    const list = own.parentElement!;
    const size = own.getBoundingClientRect();
    const area = list.getBoundingClientRect();
    const place = { x: size.left - area.left, y: size.top - area.top };
    const grab = { x: press.clientX - size.left, y: press.clientY - size.top };
    let last: Drag = { from, to: from, x: 0, y: 0 };

    const follow = (e: PointerEvent) => {
      if (e.pointerId !== press.pointerId) return;
      // Where the row belongs, measured from its list because the page may have scrolled since the start.
      const now = list.getBoundingClientRect();
      const home = { left: now.left + place.x, top: now.top + place.y };
      let to = from;
      let nearest = Math.hypot(home.left + size.width / 2 - e.clientX, home.top + size.height / 2 - e.clientY);
      for (const [i, row] of items.current) {
        if (i === from) continue;
        const r = row.getBoundingClientRect();
        const away = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY);
        if (away < nearest) [nearest, to] = [away, i];
      }
      if (to !== last.to && to !== from) items.current.get(to)?.scrollIntoView({ block: "nearest" });
      last = { from, to, x: e.clientX - grab.x - home.left, y: e.clientY - grab.y - home.top };
      setDrag(last);
    };
    const stop = (keep: boolean) => {
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape);
      setDrag(null);
      if (keep && last.to !== from) onMove(from, last.to);
    };
    const drop = (e: PointerEvent) => e.pointerId === press.pointerId && stop(true);
    const cancel = (e: PointerEvent) => e.pointerId === press.pointerId && stop(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && stop(false);
    window.addEventListener("pointermove", follow);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape);
  };

  return {
    /** Which row is on the move and where it would land. */
    drag,
    handle: (i: number) => ({
      onPointerDown: (e: Press) => start(i, e),
      // A finger on the handle drags instead of scrolling the page.
      style: { touchAction: "none" } as CSSProperties,
    }),
    item: (i: number) => ({
      ref: (row: HTMLElement | null) => {
        if (row) items.current.set(i, row);
        else items.current.delete(i);
      },
      style:
        drag?.from === i
          ? ({ transform: `translate(${drag.x}px, ${drag.y}px)`, zIndex: 20, position: "relative" } as CSSProperties)
          : undefined,
    }),
  };
}

/** The list with one entry taken out and put back at another place. */
export function reordered<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
