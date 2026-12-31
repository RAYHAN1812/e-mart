import "server-only";
import { countOf } from "@/lib/bn";
import { MEDIA_AREAS, isStoredPath, needsStill, type MediaArea } from "@/lib/media-areas";
import { noteProblem } from "@/lib/monitor";
import { fetchRemoteImage } from "@/lib/remote-image";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkImage } from "@/lib/uploads";

export type StoredPicture = { path: string; width: number; height: number };

const hashOf = async (file: File) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))
    .toString("hex")
    .slice(0, 40);

/**
 * Checks a picture (a file, or the https address of one) and stores it with the staff member's own session, so the storage
 * rules decide as well. Callers check the permission of the area first. The name comes from the content: nothing in it was
 * chosen by the person who sent it, and the same picture sent twice is stored once.
 */
export async function storePicture(area: MediaArea, from: unknown): Promise<StoredPicture | { error: string }> {
  const { bucket, folder } = MEDIA_AREAS[area];
  const still = needsStill(area);
  const img = await (typeof from === "string" ? fetchRemoteImage(from, still) : checkImage(from, still));
  if ("error" in img) return img;
  const path = `${folder}/${await hashOf(img.file)}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from(bucket)
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error && !/exists|duplicate/i.test(error.message)) {
    await noteProblem("media", `store ${folder}`, error);
    return { error: "The picture storage didn't accept the picture. Try again in a minute." };
  }
  return { path, width: img.width, height: img.height };
}

/** The paths that are not in the shop's storage. Throws when the storage doesn't answer, so nobody saves on a guess. */
export async function missingPictures(area: MediaArea, paths: string[]): Promise<string[]> {
  const files = createSupabaseAdminClient().storage.from(MEDIA_AREAS[area].bucket);
  const found = await Promise.all(paths.map((p) => isStoredPath(p) && files.exists(p).then((r) => r.data)));
  return paths.filter((_, i) => !found[i]);
}

/** The files a form stored on the way, of this area only. See PictureInput. */
export const uploadsIn = (area: MediaArea, paths: unknown[]): string[] =>
  paths.filter((p): p is string => typeof p === "string" && p.startsWith(`${MEDIA_AREAS[area].folder}/`)).slice(0, 300);

/** The picture chosen in a form: the one that was there before, or a stored one of this area. */
export async function chosenPicture(
  area: MediaArea,
  value: FormDataEntryValue | null,
  before: string | null,
): Promise<{ path: string | null } | { error: string }> {
  const path = typeof value === "string" && value.trim() ? value.trim() : null;
  if (!path || path === before) return { path };
  if (!isStoredPath(path) || !uploadsIn(area, [path]).length) return { error: "Upload the picture in its box first." };
  const missing = await missingPictures(area, [path]).catch(() => null);
  if (!missing) return { error: "The picture storage doesn't answer. Try again in a minute." };
  return missing.length ? { error: "The picture is no longer in the shop's storage. Upload it again." } : { path };
}

/**
 * Deletes stored pictures that nothing in the shop uses any more. Call it only after the change that dropped them was saved.
 * The database decides what is still used, past orders and older versions of landing pages included. When that can't be
 * answered nothing is deleted: a left-over file does no harm and shows up under Settings → Performance.
 */
export async function removeUnusedPictures(area: MediaArea, paths: (string | null | undefined)[]): Promise<void> {
  const own = [...new Set(paths.filter((p): p is string => !!p && isStoredPath(p)))];
  if (!own.length) return;
  try {
    const db = createSupabaseAdminClient();
    const used = await db.rpc("media_in_use", { p_paths: own }).throwOnError();
    const unused = own.filter((p) => !(used.data as string[]).includes(p));
    if (!unused.length) return;
    const { error } = await db.storage.from(MEDIA_AREAS[area].bucket).remove(unused);
    if (error) throw error;
  } catch (e) {
    await noteProblem("media", `remove ${MEDIA_AREAS[area].folder}`, e);
  }
}

export type LeftOver = { bucket: string; path: string; bytes: number };
/** Table name the clean-ups carry in the audit log. */
export const MEDIA_LOG = "unused_pictures";

/** Stored pictures that nothing in the shop uses and that are older than a day, 500 at most. Null without an answer. */
export async function leftOverPictures(): Promise<LeftOver[] | null> {
  const { data, error } = await createSupabaseAdminClient().rpc("unused_media");
  if (error) await noteProblem("media", "list unused pictures", error);
  return error ? null : (data as LeftOver[]);
}

/** Deletes them, after asking the database once more what is unused, and notes who did it. Null when it didn't work. */
export async function removeLeftOvers(userId: string): Promise<string | null> {
  const list = await leftOverPictures();
  if (!list) return null;
  const db = createSupabaseAdminClient();
  let gone = 0;
  for (const bucket of new Set(list.map((f) => f.bucket))) {
    const paths = list.filter((f) => f.bucket === bucket).map((f) => f.path);
    const { data, error } = await db.storage.from(bucket).remove(paths);
    if (error) await noteProblem("media", "remove unused pictures", error);
    gone += data?.length ?? 0;
  }
  const done = countOf(gone, "picture");
  if (gone)
    await db
      .from("audit_logs")
      .insert({ actor_id: userId, action: "DELETE", table_name: MEDIA_LOG, old_data: { name: done } });
  return gone === list.length ? done : null;
}
