// Copies every file in every storage bucket from the old project to the new one (safe to re-run).
import { createClient } from "@supabase/supabase-js";
const need = (k) => process.env[k] || (console.error(`Missing ${k}. Run: source env.sh`), process.exit(1));
const oldDb = createClient(need("OLD_SUPABASE_URL"), need("OLD_SERVICE_KEY"), { auth: { persistSession: false } });
const newDb = createClient(need("NEW_SUPABASE_URL"), need("NEW_SERVICE_KEY"), { auth: { persistSession: false } });

async function walk(db, bucket, prefix = "") {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw error;
    if (!data.length) break;
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) out.push(...(await walk(db, bucket, p)));
      else out.push(p);
    }
    if (data.length < 100) break;
  }
  return out;
}

const { data: buckets, error } = await oldDb.storage.listBuckets();
if (error) throw error;
for (const b of buckets) {
  const { error: e } = await newDb.storage.createBucket(b.id, {
    public: b.public,
    fileSizeLimit: b.file_size_limit ?? undefined,
    allowedMimeTypes: b.allowed_mime_types ?? undefined,
  });
  if (e && !/already exists/i.test(e.message)) throw e;
  const files = await walk(oldDb, b.id);
  let n = 0;
  for (const p of files) {
    const { data: blob, error: de } = await oldDb.storage.from(b.id).download(p);
    if (de) throw new Error(`download ${b.id}/${p}: ${de.message}`);
    const { error: ue } = await newDb.storage.from(b.id).upload(p, blob, { upsert: true, contentType: blob.type });
    if (ue) throw new Error(`upload ${b.id}/${p}: ${ue.message}`);
    if (++n % 25 === 0) console.log(`  ${b.id}: ${n}/${files.length}`);
  }
  console.log(`${b.id}: ${files.length} files copied`);
}
console.log("Done. Next: node 04-verify.mjs");
