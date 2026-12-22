// The picture storage, through Supabase's own Storage API.
import { createClient } from "@supabase/supabase-js";
import { Stop } from "./lib.mjs";

export const storage = (address, key) =>
  createClient(address.replace(/\/+$/, ""), key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;

const safe = (path) => !path.split("/").some((p) => !p || p === "." || p === "..") && !/[\\:*?"<>|\0]/.test(path);

/** Every file in every bucket. Supabase lists one folder at a time; a folder is an entry without an id. */
export async function listFiles(api) {
  const { data: buckets, error } = await api.listBuckets();
  if (error) throw new Stop(`Could not open the picture storage: ${error.message}`);
  const files = [];
  const walk = async (bucket, folder) => {
    for (let offset = 0; ; offset += 1000) {
      const page = await api
        .from(bucket)
        .list(folder, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (page.error) throw new Stop(`Could not list ${bucket}/${folder}: ${page.error.message}`);
      for (const f of page.data) {
        const path = folder ? `${folder}/${f.name}` : f.name;
        if (!f.id) await walk(bucket, path);
        else if (safe(path))
          files.push({
            key: `${bucket}/${path}`,
            bucket,
            path,
            size: f.metadata?.size ?? 0,
            type: f.metadata?.mimetype ?? "application/octet-stream",
            cache: f.metadata?.cacheControl,
            changed: f.updated_at,
          });
        else console.warn(`Skipped a file with an unusual name: ${bucket}/${path}`);
      }
      if (page.data.length < 1000) return;
    }
  };
  for (const b of buckets) await walk(b.id, "");
  return files;
}
