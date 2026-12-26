import "server-only";
import { getBrand } from "./get-brand";

/** The store's name as a file-name start ("my-store"), so downloads from different stores can be told apart. */
export function fileSlug(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 40) || "store"
  );
}

export async function storeFilePrefix(): Promise<string> {
  return fileSlug((await getBrand()).name);
}
