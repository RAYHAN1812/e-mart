import { describe, expect, it } from "vitest";
import { imageSize } from "./image-size";
import { tinyPictures } from "./test-pictures";

describe("imageSize", () => {
  it.each(Object.keys(tinyPictures))("reads %s", (name) => {
    expect(imageSize(tinyPictures[name])).toEqual({ width: 37, height: 21 });
  });
  it("skips a camera's extra data before the size", () => {
    const jpeg = tinyPictures.jpeg;
    const extra = new Uint8Array(4 + 5000);
    extra.set([0xff, 0xe1, (5002 >> 8) & 255, 5002 & 255]);
    const withExtra = new Uint8Array([...jpeg.slice(0, 2), ...extra, ...jpeg.slice(2)]);
    expect(imageSize(withExtra)).toEqual({ width: 37, height: 21 });
    expect(imageSize(withExtra.slice(0, 3000))).toBeNull();
  });
  it("gives nothing for a cut-off file, text or no bytes", () => {
    for (const name of Object.keys(tinyPictures)) expect(imageSize(tinyPictures[name].slice(0, 14))).toBeNull();
    expect(imageSize(new TextEncoder().encode("<html>not a picture at all, really</html>"))).toBeNull();
    expect(imageSize(new Uint8Array())).toBeNull();
  });
});
