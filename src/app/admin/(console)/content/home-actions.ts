"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { requirePermission } from "@/lib/auth/session";
import { CONTENT_TAG } from "@/lib/catalog/queries";
import { picturesIn, problemsOf, type HomeDraft } from "@/lib/content/home-draft";
import { homeFrom, liveHome, readHome, storedHome } from "@/lib/content/home-store";
import { isStoredPath } from "@/lib/media-areas";
import { noteProblem } from "@/lib/monitor";
import { missingPictures, removeUnusedPictures, uploadsIn } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;
/** `seen` is the save time of the draft the editor knows, `base` the newest version it knows. */
type Seen = { seen: string | null; base: number | null };
type Work = Seen & {
  data: unknown;
  /** Pictures stored from this editor. The ones nothing uses in the end are deleted. */
  uploaded?: string[];
};
export type HomeState = Partial<Seen> & {
  ok?: string;
  error?: string;
  /** The banner or section the error is about. */
  at?: string;
  data?: HomeDraft;
};

const STALE =
  "Someone else changed the home page after you opened it. Copy anything you want to keep, then reload to see their version.";
const NEEDS_UPDATE = "Database update required: apply migration 20261226000200_home_page_drafts.sql first.";
const isMissing = (m: string) => /homepage_draft|homepage_versions|publish_homepage/.test(m);

const seenSchema = z.object({ seen: z.string().max(40).nullable(), base: z.number().int().nullable() });
const uploads = (paths: unknown) => uploadsIn("site", Array.isArray(paths) ? paths : []);

const newestVersion = async (db: Db) =>
  (
    await db
      .from("homepage_versions")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle()
      .throwOnError()
  ).data?.id ?? null;

/** Stores the draft when nobody else changed the home page since `from`. */
async function store(
  db: Db,
  userId: string,
  data: HomeDraft,
  from: Seen,
): Promise<{ seen: string } | { error: string }> {
  if (!from.seen && (await newestVersion(db)) !== from.base) return { error: STALE };
  const row = { data, updated_by: userId };
  const res = from.seen
    ? await db.from("homepage_draft").update(row).eq("updated_at", from.seen).select("updated_at").maybeSingle()
    : await db.from("homepage_draft").insert(row).select("updated_at").maybeSingle();
  if (res.error?.code === "23505" || (!res.error && !res.data)) return { error: STALE };
  if (res.error) return { error: isMissing(res.error.message) ? NEEDS_UPDATE : "Couldn't save the draft. Try again." };
  return { seen: res.data!.updated_at };
}

/** Keeps the changes as a draft. Visitors still see what was published. */
export async function saveHomeDraft(work: Work): Promise<HomeState> {
  const ctx = await requirePermission("content.write");
  const from = seenSchema.safeParse(work);
  const read = readHome(work.data);
  if (!from.success) return { error: STALE };
  if ("error" in read) return read;
  const stored = await store(await createSupabaseServerClient(), ctx.userId, read.data, from.data);
  return "error" in stored
    ? stored
    : { ok: "Draft saved. Visitors still see the published page.", seen: stored.seen, data: read.data };
}

/** Puts everything online in one step, and keeps the replaced content under Earlier versions. */
export async function publishHome(work: Work): Promise<HomeState> {
  const ctx = await requirePermission("content.write");
  const from = seenSchema.safeParse(work);
  const read = readHome(work.data);
  if (!from.success) return { error: STALE };
  if ("error" in read) return read;
  const { data } = read;
  const db = await createSupabaseServerClient();
  const [live, before, categories] = await Promise.all([
    liveHome(db),
    storedHome(db),
    db.from("categories").select("id, slug").throwOnError(),
  ]);
  const [problem] = problemsOf(data, categories.data);
  if (problem) return { error: problem.message, at: problem.id };
  const online = new Set(picturesIn(live));
  const fresh = picturesIn(data).filter((p) => isStoredPath(p) && !online.has(p));
  const gone = await missingPictures("site", fresh).catch(() => null);
  if (!gone) return { error: "The picture storage doesn't answer. Try again in a minute." };
  if (gone.length) {
    const at = [...data.banners, ...data.sections].find((x) => JSON.stringify(x).includes(gone[0]!));
    return { error: "A picture is no longer in the shop's storage. Upload it again.", at: at?.id };
  }

  const stored = await store(db, ctx.userId, data, from.data);
  if ("error" in stored) return stored;
  const { data: version, error } = await db.rpc("publish_homepage", { p_expected: stored.seen });
  if (error) {
    if (error.message.includes("stale_draft")) return { error: STALE };
    await noteProblem("page", "publish home page", error);
    return {
      error: "Couldn't publish. Your changes are kept as a draft and the shop did not change.",
      seen: stored.seen,
    };
  }
  await removeUnusedPictures("site", [...uploads(work.uploaded), ...(before ? picturesIn(before.data) : [])]);
  refreshShop(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "Published. Visitors see it now.", seen: null, base: version as number, data };
}

/** Throws the draft away and gives back what is online. */
export async function discardHomeDraft(work: { seen: string; uploaded?: string[] }): Promise<HomeState> {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("homepage_draft")
    .delete()
    .eq("updated_at", String(work.seen).slice(0, 40))
    .select("data");
  if (error) return { error: "Couldn't discard the draft. Try again." };
  if (!data.length) return { error: STALE };
  await removeUnusedPictures("site", [...uploads(work.uploaded), ...picturesIn(homeFrom(data[0]!.data))]);
  revalidatePath("/admin/content");
  return {
    ok: "Draft discarded. This is what visitors see.",
    seen: null,
    base: await newestVersion(db),
    data: await liveHome(db),
  };
}

/** An earlier version, to look at and publish again from the editor. */
export async function openHomeVersion(id: number): Promise<HomeState> {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("homepage_versions")
    .select("data")
    .eq("id", Math.trunc(Number(id)))
    .maybeSingle();
  if (error || !data) return { error: "This version is no longer there." };
  return { ok: "This version is open in the editor. Publish it to put it back online.", data: homeFrom(data.data) };
}
