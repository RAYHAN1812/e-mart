/**
 * Reads a picture's width and height from its first bytes (JPEG, PNG, WebP, AVIF), without decoding it.
 * Null when the format is unknown or the size isn't within the bytes given.
 */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, length: number) => String.fromCharCode(...bytes.subarray(from, from + length));
  const size = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
  try {
    if (v.getUint32(0) === 0x89504e47) return size(v.getUint32(16), v.getUint32(20));
    if (v.getUint16(0) === 0xffd8) {
      // Walk the JPEG's segments to the frame header (C0 to CF, except the three that hold tables).
      for (let i = 2; ; i += 2 + v.getUint16(i + 2)) {
        while (v.getUint8(i) === 0xff && v.getUint8(i + 1) === 0xff) i++;
        const marker = v.getUint8(i + 1);
        if (v.getUint8(i) !== 0xff) return null;
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
          return size(v.getUint16(i + 7), v.getUint16(i + 5));
      }
    }
    if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
      const kind = text(12, 4);
      if (kind === "VP8X") return size(1 + u24(v, 24), 1 + u24(v, 27));
      if (kind === "VP8 ") return size(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
      if (kind === "VP8L") {
        const bits = v.getUint32(21, true);
        return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
      }
    }
    if (text(4, 4) === "ftyp")
      // The largest "ispe" box is the picture itself; smaller ones are its tiles or thumbnail.
      for (let i = 8, best = null as ReturnType<typeof size>; ; i++) {
        if (i + 16 > v.byteLength) return best;
        if (v.getUint32(i) !== 0x69737065) continue;
        const found = size(v.getUint32(i + 8), v.getUint32(i + 12));
        if (found && (!best || found.width * found.height > best.width * best.height)) best = found;
      }
  } catch {
    // The size lies beyond the bytes given.
  }
  return null;
}

const u24 = (v: DataView, at: number) => v.getUint16(at, true) | (v.getUint8(at + 2) << 16);
