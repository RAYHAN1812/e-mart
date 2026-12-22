import { describe, expect, it } from "vitest";
import { imageSize } from "./image-size";

const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));

// Tiny pictures made with Pillow, 37 wide and 21 high.
const files: Record<string, string> = {
  png: "iVBORw0KGgoAAAANSUhEUgAAACUAAAAVCAIAAABOhrD5AAAAJklEQVR4nGNkyHZmoCNgoqdlo/aN2jdq36h9o/aN2jdq36h9VAAAB4oA2G11luAAAAAASUVORK5CYII=",
  jpeg: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVVaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wAARCAAVACUDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCGiiigyCiiigAooooAKKKKACiiigAooooA/9k=",
  "progressive jpeg":
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVVaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wgARCAAVACUDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAVAQEBAAAAAAAAAAAAAAAAAAAAAv/aAAwDAQACEAMQAAABgIAAAAA//8QAFBABAAAAAAAAAAAAAAAAAAAAMP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAIP/aAAgBAwEBPwFf/8QAFBEBAAAAAAAAAAAAAAAAAAAAIP/aAAgBAgEBPwFf/8QAFBABAAAAAAAAAAAAAAAAAAAAMP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAMP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAEEEEEH//EABQRAQAAAAAAAAAAAAAAAAAAACD/2gAIAQMBAT8QX//EABQRAQAAAAAAAAAAAAAAAAAAACD/2gAIAQIBAT8QX//EABQQAQAAAAAAAAAAAAAAAAAAADD/2gAIAQEAAT8Qf//Z",
  webp: "UklGRj4AAABXRUJQVlA4IDIAAAAwAwCdASolABUAP5nK3Wc5Mi0npWgDIDMJZwDQkA8Kmm4AAP7fbN8sjEVzRx8PqNAAAA==",
  "lossless webp": "UklGRhwAAABXRUJQVlA4TBAAAAAvJAAFAAfQtehQ/wMR0f8A",
  "webp with extras":
    "UklGRmIAAABXRUJQVlA4WAoAAAAQAAAAJAAAFAAAQUxQSAoAAAABB1CtiAhERP8DVlA4IDIAAAAwAwCdASolABUAP5nK3Wc5Mi0npWgDIDMJZwDQkA8Kmm4AAP7fbN8sjEVzRx8PqNAAAA==",
  avif: "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAJwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAJQAAABUAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAL21kYXQSAAoJGBUko0QENBoQMhgex4eFWd///+LAAADcqMEFWTWef7hByYA=",
};

describe("imageSize", () => {
  it.each(Object.keys(files))("reads %s", (name) => {
    expect(imageSize(bytes(files[name]))).toEqual({ width: 37, height: 21 });
  });
  it("skips a camera's extra data before the size", () => {
    const jpeg = bytes(files.jpeg);
    const extra = new Uint8Array(4 + 5000);
    extra.set([0xff, 0xe1, (5002 >> 8) & 255, 5002 & 255]);
    const withExtra = new Uint8Array([...jpeg.slice(0, 2), ...extra, ...jpeg.slice(2)]);
    expect(imageSize(withExtra)).toEqual({ width: 37, height: 21 });
    expect(imageSize(withExtra.slice(0, 3000))).toBeNull();
  });
  it("gives nothing for a cut-off file, text or no bytes", () => {
    for (const name of Object.keys(files)) expect(imageSize(bytes(files[name]).slice(0, 14))).toBeNull();
    expect(imageSize(new TextEncoder().encode("<html>not a picture at all, really</html>"))).toBeNull();
    expect(imageSize(new Uint8Array())).toBeNull();
  });
});
