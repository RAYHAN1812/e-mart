import { lookup, type LookupAddress } from "node:dns";
import { get, type RequestOptions } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { checkImage, MAX_IMAGE_BYTES, tooBig, type CheckedImage } from "./uploads";

const range = (family: "ipv4" | "ipv6", ...nets: [string, number][]) => {
  const list = new BlockList();
  for (const [net, bits] of nets) list.addSubnet(net, bits, family);
  return list;
};
/** Private, loopback, link-local, shared (100.64), test, relay, multicast and reserved IPv4 ranges. */
const closedV4 = range(
  "ipv4",
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
);
const anyV4 = range("ipv4", ["0.0.0.0", 0]);
/** The only public IPv6 range, and the parts of it that tunnel to other addresses or are for examples. */
const publicV6 = range("ipv6", ["2000::", 3]);
const closedV6 = range("ipv6", ["2001::", 23], ["2001:db8::", 32], ["2002::", 16]);

/** True for every address that isn't on the public internet, also when an IPv4 address is written as IPv6. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return closedV4.check(ip);
  if (isIP(ip) !== 6) return true;
  if (anyV4.check(ip, "ipv6")) return closedV4.check(ip, "ipv6");
  return !publicV6.check(ip, "ipv6") || closedV6.check(ip, "ipv6");
}

const REDIRECTS = 3;
const TIMEOUT_MS = 8000;
const NOT_ALLOWED = "That address can't be used.";

/** Resolves a name for the connection itself, so the address that was checked is the one that is used. */
const publicLookup: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found: LookupAddress[] = []) => {
    if (error) return done(error, "", 0);
    if (!found.length || found.some((a) => isPrivateAddress(a.address))) return done(new Error(NOT_ALLOWED), "", 0);
    if (options.all) done(null, found);
    else done(null, found[0].address, found[0].family);
  });

type Answer = { status: number; location?: string; body: Buffer };

/** One request, stopped as soon as the answer is larger than a picture may be. */
export function download(url: URL, options: RequestOptions = {}): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const request = get(
      url,
      {
        lookup: publicLookup,
        headers: { Accept: "image/*" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        agent: false,
        ...options,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const parts: Buffer[] = [];
        let size = 0;
        const stop = () => request.destroy(new Error(tooBig));
        if (Number(res.headers["content-length"] ?? 0) > MAX_IMAGE_BYTES) return stop();
        res.on("data", (part: Buffer) => {
          size += part.length;
          if (size > MAX_IMAGE_BYTES) stop();
          else parts.push(part);
        });
        res.on("error", reject);
        res.on("end", () => resolve({ status, location: res.headers.location, body: Buffer.concat(parts) }));
      },
    );
    request.on("error", reject);
  });
}

function assertPublic(u: URL) {
  if (u.protocol !== "https:" || u.username || u.password || u.port)
    throw new Error("Use a plain https:// image link.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  // An address written out needs no lookup, so it is checked here; names are checked by publicLookup.
  if (isIP(host) && isPrivateAddress(host)) throw new Error(NOT_ALLOWED);
}

/**
 * Downloads a public https image on the server so it can be stored with the shop's own images. Every connection,
 * also after a redirect, may only go to a public address; at most 3 redirects, 4 MB, 8 seconds each. The bytes are
 * checked as a real image by checkImage before anything is saved.
 */
export async function fetchRemoteImage(raw: string, still = false): Promise<CheckedImage | { error: string }> {
  try {
    let url = new URL(raw.trim());
    for (let hop = 0; hop <= REDIRECTS; hop++) {
      assertPublic(url);
      const { status, location, body } = await download(url);
      if (status >= 300 && status < 400 && location) {
        url = new URL(location, url);
        continue;
      }
      if (status < 200 || status >= 300) return { error: `The image link answered with an error (HTTP ${status}).` };
      return await checkImage(new File([new Uint8Array(body)], "remote-image"), still);
    }
    return { error: "The image link redirects too many times." };
  } catch (e) {
    const known = ["Use a plain https:// image link.", NOT_ALLOWED, tooBig];
    return { error: e instanceof Error && known.includes(e.message) ? e.message : "Couldn't download that image." };
  }
}
