/** The sums behind the picture editor: what turning, mirroring, straightening, cropping and resizing do to the frame. */

export type Size = { w: number; h: number };
/** The part that is kept, in dots of the picture as it is shown (after turning). */
export type Frame = { x: number; y: number; w: number; h: number };
export type Edit = {
  /** Quarter turns to the right. */
  turns: number;
  mirrored: boolean;
  /** Degrees to the right, -15 to 15, to straighten a picture. */
  tilt: number;
  /** Width divided by height the frame has to keep; null when it is free. */
  shape: number | null;
  frame: Frame;
  /** Width of the finished picture in dots; null keeps every dot of the frame. */
  width: number | null;
};

/** The shop never shows a larger picture, and larger files only make pages slow. */
export const MAX_SIDE = 2400;
export const MIN_SIDE = 40;
export const MAX_TILT = 15;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

export const untouched = (picture: Size): Edit => ({
  turns: 0,
  mirrored: false,
  tilt: 0,
  shape: null,
  frame: { x: 0, y: 0, ...picture },
  width: null,
});

/** The picture's size as it is shown. */
export const shownSize = (picture: Size, turns: number): Size =>
  turns % 2 ? { w: picture.h, h: picture.w } : { w: picture.w, h: picture.h };

export const isUntouched = (picture: Size, e: Edit) =>
  !e.turns &&
  !e.mirrored &&
  !e.tilt &&
  e.width === null &&
  Math.round(e.frame.w) === picture.w &&
  Math.round(e.frame.h) === picture.h;

/** The largest frame of this shape around the middle of the present one. */
export function withShape(picture: Size, e: Edit, shape: number | null): Edit {
  if (!shape) return { ...e, shape: null };
  const all = shownSize(picture, e.turns);
  const w = Math.min(all.w, all.h * shape);
  const h = w / shape;
  const x = clamp(e.frame.x + e.frame.w / 2 - w / 2, 0, all.w - w);
  const y = clamp(e.frame.y + e.frame.h / 2 - h / 2, 0, all.h - h);
  return { ...e, shape, frame: { x, y, w, h } };
}

/** A quarter turn to the right (1) or to the left (-1). The frame turns with the picture. */
export function turned(picture: Size, e: Edit, way: 1 | -1): Edit {
  const all = shownSize(picture, e.turns);
  const { x, y, w, h } = e.frame;
  const frame = way === 1 ? { x: all.h - y - h, y: x, w: h, h: w } : { x: y, y: all.w - x - w, w: h, h: w };
  // In the mirror a right turn is a left turn.
  const next = { ...e, turns: (e.turns + (e.mirrored ? -way : way) + 4) % 4, frame };
  return e.shape && e.shape !== 1 ? withShape(picture, next, e.shape) : next;
}

export function mirrored(picture: Size, e: Edit): Edit {
  const all = shownSize(picture, e.turns);
  return { ...e, mirrored: !e.mirrored, frame: { ...e.frame, x: all.w - e.frame.x - e.frame.w } };
}

export function moved(picture: Size, e: Edit, dx: number, dy: number): Edit {
  const all = shownSize(picture, e.turns);
  const { w, h } = e.frame;
  return { ...e, frame: { w, h, x: clamp(e.frame.x + dx, 0, all.w - w), y: clamp(e.frame.y + dy, 0, all.h - h) } };
}

/** Pulls a side or corner of the frame. `side` says which: -1 left or top, 1 right or bottom, 0 not that way. */
export function pulled(picture: Size, e: Edit, side: { x: -1 | 0 | 1; y: -1 | 0 | 1 }, dx: number, dy: number): Edit {
  const all = shownSize(picture, e.turns);
  const f = e.frame;
  const min = Math.min(MIN_SIDE, all.w, all.h);
  // The room on each side of the edge that stays where it is.
  const roomX = side.x < 0 ? f.x + f.w : side.x > 0 ? all.w - f.x : all.w;
  const roomY = side.y < 0 ? f.y + f.h : side.y > 0 ? all.h - f.y : all.h;
  let w = clamp(f.w + side.x * dx, min, roomX);
  let h = clamp(f.h + side.y * dy, min, roomY);
  if (e.shape) {
    // The side that was pulled leads, the other one follows, and both stay inside the picture.
    if (!side.x || (side.y && Math.abs(dy) > Math.abs(dx))) w = h * e.shape;
    w = clamp(w, min * Math.max(1, e.shape), Math.min(roomX, roomY * e.shape));
    h = w / e.shape;
  }
  const x = side.x < 0 ? f.x + f.w - w : side.x > 0 ? f.x : clamp(f.x + (f.w - w) / 2, 0, all.w - w);
  const y = side.y < 0 ? f.y + f.h - h : side.y > 0 ? f.y : clamp(f.y + (f.h - h) / 2, 0, all.h - h);
  return { ...e, frame: { x, y, w, h } };
}

/** The largest width the finished picture can have: never more dots than the frame holds. */
export const largestWidth = ({ frame }: Edit) =>
  Math.max(1, Math.round(frame.w * Math.min(1, MAX_SIDE / Math.max(frame.w, frame.h))));

/** Width and height of the finished picture. */
export function resultSize(e: Edit): Size {
  const w = clamp(e.width ?? Infinity, 1, largestWidth(e));
  return { w, h: Math.max(1, Math.round((w * e.frame.h) / e.frame.w)) };
}

/** How much a tilted picture has to grow so no empty corner shows. */
export function growth(size: Size, tilt: number): number {
  const a = (Math.abs(tilt) * Math.PI) / 180;
  return Math.cos(a) + Math.sin(a) * Math.max(size.w / size.h, size.h / size.w);
}

type Pen = Pick<CanvasRenderingContext2D, "scale" | "translate" | "rotate" | "drawImage">;

/** Draws the part inside `frame`, `zoom` times its size. */
export function drawEdit(pen: Pen, source: CanvasImageSource, picture: Size, e: Edit, frame: Frame, zoom: number) {
  const all = shownSize(picture, e.turns);
  const grow = growth(all, e.tilt);
  pen.scale(zoom, zoom);
  pen.translate(all.w / 2 - frame.x, all.h / 2 - frame.y);
  if (e.mirrored) pen.scale(-1, 1);
  pen.rotate(((e.turns * 90 + (e.mirrored ? -e.tilt : e.tilt)) * Math.PI) / 180);
  pen.scale(grow, grow);
  pen.drawImage(source, -picture.w / 2, -picture.h / 2, picture.w, picture.h);
}
