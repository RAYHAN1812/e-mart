import { describe, expect, it } from "vitest";
import {
  drawEdit,
  isUntouched,
  largestWidth,
  MAX_SIDE,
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
} from "./photo-edit";

const picture = { w: 900, h: 600 };
const start = untouched(picture);

/** Draws on paper: answers where a dot of the picture (0 to 1 from its top left) lands on the finished one. */
function land(e: Edit, u: number, v: number) {
  let m = [1, 0, 0, 1, 0, 0];
  const mul = ([a, b, c, d, x, y]: number[]) => {
    const [A, B, C, D, X, Y] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * x + C * y + X, B * x + D * y + Y];
  };
  let box = [0, 0, 0, 0];
  const pen = {
    scale: (x: number, y: number) => mul([x, 0, 0, y, 0, 0]),
    translate: (x: number, y: number) => mul([1, 0, 0, 1, x, y]),
    rotate: (r: number) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    drawImage: (_: unknown, ...at: number[]) => (box = at),
  };
  drawEdit(pen as never, null as never, picture, e, e.frame, 1);
  const [x, y] = [box[0] + box[2] * u, box[1] + box[3] * v];
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]].map((n) => Math.round(n) + 0);
}

describe("picture editing sums", () => {
  it("starts with the whole picture and knows when nothing was changed", () => {
    expect(isUntouched(picture, start)).toBe(true);
    expect(resultSize(start)).toEqual(picture);
    expect(land(start, 0, 0)).toEqual([0, 0]);
    expect(land(start, 1, 1)).toEqual([900, 600]);
    const around = [1, 1, 1, 1].reduce((e) => turned(picture, e, 1), start);
    expect(isUntouched(picture, around)).toBe(true);
    expect(isUntouched(picture, { ...start, tilt: 1 })).toBe(false);
  });

  it("turns the picture: the top left corner goes to the top right, and back", () => {
    const right = turned(picture, start, 1);
    expect(resultSize(right)).toEqual({ w: 600, h: 900 });
    expect(land(right, 0, 0)).toEqual([600, 0]);
    expect(land(turned(picture, start, -1), 0, 0)).toEqual([0, 900]);
    expect(land(mirrored(picture, start), 0, 0)).toEqual([900, 0]);
  });

  it("keeps the same part of the picture in the frame while turning and mirroring", () => {
    // A frame around the dots from 100,50 to 400,250.
    const cut: Edit = { ...start, frame: { x: 100, y: 50, w: 300, h: 200 } };
    const corners = [100 / 900, 400 / 900].flatMap((u) => [50 / 600, 250 / 600].map((v) => [u, v]));
    let e = cut;
    for (const step of ["right", "mirror", "right", "left", "mirror", "left", "left", "mirror"]) {
      e = step === "mirror" ? mirrored(picture, e) : turned(picture, e, step === "right" ? 1 : -1);
      const { w, h } = e.frame;
      const got = corners.map(([u, v]) => land(e, u, v).join()).sort();
      expect(got, step).toEqual([`0,0`, `0,${h}`, `${w},0`, `${w},${h}`].sort());
    }
  });

  it("keeps the chosen shape, inside the picture, however the frame is pulled", () => {
    for (const shape of [1, 4 / 3, 3 / 4, 16 / 9]) {
      let e = withShape(picture, start, shape);
      expect(e.frame.w / e.frame.h).toBeCloseTo(shape);
      for (const [x, y, dx, dy] of [
        [1, 1, -300, -20],
        [-1, 0, -900, 0],
        [0, 1, 0, 700],
        [1, -1, -5000, 5000],
        [1, 1, 5000, 5000],
      ] as const) {
        e = pulled(picture, e, { x, y }, dx, dy);
        const { frame: f } = e;
        expect(f.w / f.h).toBeCloseTo(shape);
        expect(Math.min(f.x, f.y)).toBeGreaterThanOrEqual(-0.001);
        expect(f.x + f.w).toBeLessThanOrEqual(900.001);
        expect(f.y + f.h).toBeLessThanOrEqual(600.001);
        expect(Math.min(f.w, f.h)).toBeGreaterThanOrEqual(39.999);
      }
    }
  });

  it("moves the frame no further than the edges", () => {
    const e = withShape(picture, start, 1);
    expect(moved(picture, e, 5000, 5000).frame).toEqual({ x: 300, y: 0, w: 600, h: 600 });
    expect(moved(picture, e, -5000, 0).frame.x).toBe(0);
  });

  it("makes a picture smaller but never larger than its own dots or the shop's limit", () => {
    expect(resultSize({ ...start, width: 300 })).toEqual({ w: 300, h: 200 });
    expect(resultSize({ ...start, width: 5000 })).toEqual(picture);
    const huge = untouched({ w: 6000, h: 3000 });
    expect(largestWidth(huge)).toBe(MAX_SIDE);
    expect(resultSize(huge)).toEqual({ w: 2400, h: 1200 });
    expect(resultSize(untouched({ w: 3000, h: 6000 }))).toEqual({ w: 1200, h: 2400 });
  });

  it("leaves no empty corner when a picture is straightened", () => {
    for (const turns of [0, 1, 2, 3])
      for (const flip of [false, true])
        for (const tilt of [-MAX_TILT, -3, 0.5, MAX_TILT]) {
          const all = shownSize(picture, turns);
          const e: Edit = { ...start, turns, mirrored: flip, tilt, frame: { x: 0, y: 0, ...all } };
          // Every corner of the finished picture lies inside the four sides of the drawn one.
          const [a, b, , d] = [land(e, 0, 0), land(e, 1, 0), land(e, 1, 1), land(e, 0, 1)];
          const side = ([x, y]: number[], from: number[], to: number[]) =>
            ((x - from[0]) * (to[0] - from[0]) + (y - from[1]) * (to[1] - from[1])) /
            ((to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2);
          for (const corner of [
            [0, 0],
            [all.w, 0],
            [0, all.h],
            [all.w, all.h],
          ])
            for (const t of [side(corner, a, b), side(corner, a, d)]) {
              expect(t).toBeGreaterThan(-0.005);
              expect(t).toBeLessThan(1.005);
            }
        }
  });
});
