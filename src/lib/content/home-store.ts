import "server-only";
import { can, type StaffContext } from "@/lib/auth/permissions";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { homeDraftSchema, type BannerDraft, type HomeDraft, type SectionDraft } from "./home-draft";

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Row = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Rows of the two tables, a stored draft or an earlier version, in the form the editor uses. Older ones miss some fields. */
export const homeFrom = (d: { banners?: unknown; sections?: unknown } | null): HomeDraft => ({
  banners: ((d?.banners ?? []) as Row[]).map((b) => ({
    id: String(b.id),
    placement: b.placement as BannerDraft["placement"],
    title: text(b.title),
    subtitle: text(b.subtitle),
    alt: text(b.alt),
    image_path: text(b.image_path),
    mobile_image_path: text(b.mobile_image_path),
    text_position: (b.text_position as BannerDraft["text_position"]) ?? "none",
    link_url: text(b.link_url),
    cta_label: text(b.cta_label),
    category_id: text(b.category_id),
    starts_at: text(b.starts_at),
    ends_at: text(b.ends_at),
    is_active: b.is_active === true,
  })),
  sections: ((d?.sections ?? []) as Row[]).map((s) => ({
    id: String(s.id),
    kind: s.kind as SectionDraft["kind"],
    title: text(s.title),
    config: (s.config as SectionDraft["config"]) ?? {},
    is_active: s.is_active === true,
  })),
});

export type HomeVersion = { id: number; action: "first" | "published"; created_at: string; by: string | null };
export type LoadedHome = {
  /** The shared draft, or what is online while there is none. */
  data: HomeDraft;
  /** Save time of the draft; null without one. */
  seen: string | null;
  /** The newest version when this was read. A draft that starts from an older one must not replace it unseen. */
  base: number | null;
  draftBy: string | null;
  versions: HomeVersion[];
};

/** What visitors get now. */
export async function liveHome(db: Db): Promise<HomeDraft> {
  const [banners, sections] = await Promise.all([
    db.from("banners").select("*").order("placement").order("position").order("created_at").order("id").throwOnError(),
    db
      .from("homepage_sections")
      .select("id, kind, title, config, is_active")
      .order("position")
      .order("id")
      .throwOnError(),
  ]);
  return homeFrom({ banners: banners.data, sections: sections.data });
}

/** The draft as it is stored; null when there is none. */
export async function storedHome(db: Db): Promise<{ data: HomeDraft; seen: string; by: string | null } | null> {
  const { data } = await db.from("homepage_draft").select("data, updated_at, updated_by").maybeSingle().throwOnError();
  return data ? { data: homeFrom(data.data), seen: data.updated_at, by: data.updated_by } : null;
}

export async function loadHome(ctx: StaffContext): Promise<LoadedHome> {
  const db = await createSupabaseServerClient();
  const [draft, history, staff] = await Promise.all([
    storedHome(db),
    db
      .from("homepage_versions")
      .select("id, action, created_at, created_by")
      .order("id", { ascending: false })
      .limit(50)
      .throwOnError(),
    can(ctx, "staff.manage") ? db.rpc("admin_staff_list") : Promise.resolve({ data: [] }),
  ]);
  const emails = new Map(((staff.data ?? []) as { user_id: string; email: string }[]).map((x) => [x.user_id, x.email]));
  const name = (id: string | null) =>
    id ? (id === ctx.userId ? "you" : (emails.get(id) ?? "another staff member")) : null;
  return {
    data: draft?.data ?? (await liveHome(db)),
    seen: draft?.seen ?? null,
    base: history.data[0]?.id ?? null,
    draftBy: name(draft?.by ?? null),
    versions: history.data.map(({ created_by, ...v }) => ({ ...v, by: name(created_by) })),
  };
}

/** Checks what the editor sent. The answer names the banner or section a problem is in. */
export function readHome(input: unknown): { data: HomeDraft } | { error: string; at?: string } {
  const parsed = homeDraftSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data };
  const issue = parsed.error.issues[0]!;
  const [list, index] = issue.path;
  const item = (input as Record<string, { id?: unknown; title?: unknown }[]> | null)?.[String(list)]?.[Number(index)];
  const title = typeof item?.title === "string" && item.title ? `“${item.title.slice(0, 60)}”: ` : "";
  return { error: `${title}${issue.message}`, at: typeof item?.id === "string" ? item.id : undefined };
}
