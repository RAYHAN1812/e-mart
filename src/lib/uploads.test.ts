import { describe, expect, it } from "vitest";
import { movingPictures, stillGif, tinyPictures } from "./test-pictures";
import { checkImage, isAnimated, notStill, sniffImage } from "./uploads";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

describe("image upload checks", () => {
  it("recognises real images by their bytes", () => {
    expect(sniffImage(png)?.type).toBe("image/png");
    expect(sniffImage(jpg)?.ext).toBe("jpg");
  });
  it("rejects a script renamed as a photo", async () => {
    const fake = new File(["<script>alert(1)</script>"], "photo.png", { type: "image/png" });
    expect(await checkImage(fake)).toEqual({ error: "Use a JPG, PNG, WebP or AVIF image." });
  });
  it("rejects files over 4 MB", async () => {
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    expect(await checkImage(big)).toEqual({ error: "Images must be 4 MB or smaller." });
  });

  const wrong = { error: "Use a JPG, PNG, WebP or AVIF image." };
  const damaged = { error: "This picture is damaged or not complete. Save it again or choose another one." };
  const file = (bytes: BlobPart, name: string, type: string) => new File([bytes], name, { type });

  it.each(Object.entries(tinyPictures))("accepts a real %s and tells its size", async (name, bytes) => {
    const type = `image/${/jpeg|png|webp|avif/.exec(name)![0]}`;
    const got = await checkImage(file(bytes, `photo.${type.split("/")[1]}`, type));
    expect(got).toMatchObject({ type, width: 37, height: 21, ext: type.split("/")[1].replace("jpeg", "jpg") });
  });
  it("goes by the content when the name or type says something else", async () => {
    expect(await checkImage(file(tinyPictures.png, "photo.jpg", "image/jpeg"))).toMatchObject({ ext: "png" });
    expect(await checkImage(file(tinyPictures.webp, "no ending", ""))).toMatchObject({ type: "image/webp" });
  });
  it("refuses programs, pages and drawings, also when their name or type looks right", async () => {
    for (const [name, type] of [
      ["photo.exe", "image/png"],
      ["photo.png.php", "image/png"],
      ["photo.svg", "image/svg+xml"],
      ["photo.gif", "image/gif"],
      ["photo.png", "text/html"],
    ])
      expect(await checkImage(file(tinyPictures.png, name, type)), name).toEqual(wrong);
    for (const text of ["MZ\x90 program", "<svg xmlns='http://www.w3.org/2000/svg'/>", "GIF89a....", "%PDF-1.7 ...."])
      expect(await checkImage(file(text, "photo.png", "image/png")), text).toEqual(wrong);
  });
  it("refuses a picture that was cut off, and nothing at all", async () => {
    for (const name of ["png", "jpeg", "webp"])
      expect(await checkImage(file(tinyPictures[name].slice(0, -20), "a", "")), name).toEqual(damaged);
    expect(await checkImage(file("", "photo.png", "image/png"))).toEqual({ error: "Choose an image." });
    for (const other of [null, "photo.png", undefined])
      expect(await checkImage(other)).toEqual({ error: "Choose an image." });
  });
  it("refuses a small file that claims to be a giant picture", async () => {
    const bomb = tinyPictures.png.slice();
    new DataView(bomb.buffer).setUint32(16, 50_000);
    new DataView(bomb.buffer).setUint32(20, 50_000);
    expect(await checkImage(file(bomb, "a.png", "image/png"))).toEqual({
      error: "This picture is 50000 × 50000. Make it smaller first.",
    });
  });
  it("refuses a moving WebP or GIF where pictures have to stand still, whatever it is called", async () => {
    for (const [ext, bytes] of Object.entries(movingPictures))
      for (const name of [`photo.${ext}`, "photo.png", "remote-image"])
        expect(await checkImage(file(bytes, name, ""), true), `${ext} as ${name}`).toEqual({ error: notStill });
    expect(await checkImage(file(stillGif, "photo.gif", "image/gif"), true)).toEqual(wrong);
  });
  it("still takes every still picture there, and a moving WebP elsewhere", async () => {
    for (const [name, bytes] of Object.entries(tinyPictures))
      expect(await checkImage(file(bytes, "photo", ""), true), name).toMatchObject({ width: 37, height: 21 });
    expect(await checkImage(file(movingPictures.webp, "a.webp", "image/webp"))).toMatchObject({ ext: "webp" });
  });
  it("can tell moving from still, also when the file is cut off", () => {
    for (const bytes of [...Object.values(tinyPictures), stillGif, new Uint8Array(), new Uint8Array(30)])
      expect(isAnimated(bytes)).toBe(false);
    for (const bytes of Object.values(movingPictures)) {
      expect(isAnimated(bytes)).toBe(true);
      for (let end = 0; end < bytes.length; end++) expect(() => isAnimated(bytes.slice(0, end))).not.toThrow();
    }
  });
});
