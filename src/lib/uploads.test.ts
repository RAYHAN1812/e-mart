import { describe, expect, it } from "vitest";
import { checkImage, sniffImage } from "./uploads";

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
  it("rejects files over 5 MB", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    expect(await checkImage(big)).toEqual({ error: "Images must be 5 MB or smaller." });
  });
});
