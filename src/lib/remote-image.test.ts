import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { download, fetchRemoteImage, isPrivateAddress } from "./remote-image";
import { MAX_IMAGE_BYTES, tooBig } from "./uploads";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "198.18.0.1",
    "203.0.113.5",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "ff02::1",
    "::ffff:10.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "::7f00:1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "2001:db8::1",
    "not an address",
  ])("blocks %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));
  it.each(["8.8.8.8", "172.32.0.1", "151.101.1.69", "192.0.66.2", "2606:4700:4700::1111", "::ffff:8.8.8.8"])(
    "allows %s",
    (ip) => expect(isPrivateAddress(ip)).toBe(false),
  );
});

describe("fetchRemoteImage", () => {
  it.each([
    "https://127.0.0.1/a.png",
    "https://2130706433/a.png",
    "https://0x7f000001/a.png",
    "https://[::1]/a.png",
    "https://[::ffff:7f00:1]/a.png",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/a.png",
  ])("refuses %s", async (url) =>
    expect(await fetchRemoteImage(url)).toEqual({ error: "That address can't be used." }),
  );
  it.each(["http://example.com/a.png", "https://user:pw@example.com/a.png", "https://example.com:8443/a.png"])(
    "refuses %s",
    async (url) => expect(await fetchRemoteImage(url)).toEqual({ error: "Use a plain https:// image link." }),
  );
});

describe("download", () => {
  let server: Server;
  let base: string;
  let ca: Buffer;
  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "remote-image-"));
    const [key, cert] = [join(dir, "key.pem"), join(dir, "cert.pem")];
    const names = ["-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"];
    const make = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-keyout", key, "-out", cert];
    execFileSync("openssl", [...make, ...names], { stdio: "ignore" });
    ca = readFileSync(cert);
    server = createServer({ key: readFileSync(key), cert: ca }, (req, res) => {
      if (req.url === "/moved") return res.writeHead(302, { location: "/a.png" }).end();
      if (req.url === "/declared") return res.writeHead(200, { "content-length": MAX_IMAGE_BYTES + 1 }).end("x");
      if (req.url === "/endless") {
        // Never says how much is coming.
        const more = () => res.write(Buffer.alloc(256 * 1024), more);
        return more();
      }
      res.writeHead(200).end("picture");
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    base = `https://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  const here = () => ({ ca, lookup: undefined });

  it("returns the bytes, and redirects as an address to check", async () => {
    expect((await download(new URL(`${base}/a.png`), here())).body.toString()).toBe("picture");
    expect(await download(new URL(`${base}/moved`), here())).toMatchObject({ status: 302, location: "/a.png" });
  });
  it.each(["/declared", "/endless"])("stops a file that is too big (%s)", async (path) =>
    expect(download(new URL(base + path), here())).rejects.toThrow(tooBig),
  );
  it("checks the address of the connection it opens", async () =>
    expect(download(new URL(`${base}/a.png`), { ca })).rejects.toThrow("That address can't be used."));
});
