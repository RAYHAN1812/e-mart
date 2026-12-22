import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { checkImage, MAX_IMAGE_BYTES } from "./uploads";

/** True for loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      a >= 224
    );
  }
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    return (
      v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || /^fe[89ab]/.test(v) || v.startsWith("ff")
    );
  }
  return true;
}

const REDIRECTS = 3;
const TIMEOUT_MS = 8000;

async function assertPublic(u: URL) {
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443"))
    throw new Error("Use a plain https:// image link.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("That address can't be used.");
}

/**
 * Downloads a public https image on the server so it can be stored with the shop's own images. The address must
 * resolve to public IPs only (checked again on each redirect), at most 3 redirects, 5 MB, 8 seconds. The bytes are
 * checked as a real image by checkImage before anything is saved.
 */
export async function fetchRemoteImage(
  raw: string,
): Promise<{ file: File; type: string; ext: string } | { error: string }> {
  try {
    let url = new URL(raw.trim());
    for (let hop = 0; hop <= REDIRECTS; hop++) {
      await assertPublic(url);
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "image/*" },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = new URL(res.headers.get("location")!, url);
        continue;
      }
      if (!res.ok) return { error: `The image link answered with an error (HTTP ${res.status}).` };
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > MAX_IMAGE_BYTES) return { error: "Images must be 5 MB or smaller." };
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > MAX_IMAGE_BYTES) return { error: "Images must be 5 MB or smaller." };
      return await checkImage(new File([buf], "remote-image"));
    }
    return { error: "The image link redirects too many times." };
  } catch (e) {
    return {
      error: e instanceof Error && /https|address/.test(e.message) ? e.message : "Couldn't download that image.",
    };
  }
}
