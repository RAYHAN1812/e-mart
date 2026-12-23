"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/action-form";
import { noteProblem } from "@/lib/monitor";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canMove, canPublish, type VideoStatus } from "@/lib/video/status";
import { FacebookError, facebookConfigured, publishPageVideo } from "@/lib/video/facebook";

const done = () => revalidatePath("/admin/video-studio");

const createSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
  product_id: z.string().uuid().optional().or(z.literal("")),
  caption: z.string().trim().max(2000).optional(),
  language: z.enum(["bn", "en", "banglish"]),
  style: z.string().trim().max(40).optional(),
  duration_seconds: z.coerce.number().int().min(5).max(90),
  aspect_ratio: z.enum(["9:16", "1:1", "16:9"]),
});

export async function createVideoProject(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("marketing.write");
  const p = createSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const v = p.data;
  const db = await createSupabaseServerClient();
  const { error } = await db.from("video_projects").insert({
    title: v.title,
    product_id: v.product_id || null,
    caption: v.caption ?? "",
    language: v.language,
    style: v.style || "clean",
    duration_seconds: v.duration_seconds,
    aspect_ratio: v.aspect_ratio,
    created_by: ctx.userId,
  });
  if (error) return { error: "Couldn't save the project." };
  done();
  return { ok: "Project created." };
}

const saveSchema = z.object({
  id: z.string().uuid(),
  caption: z.string().trim().max(2000),
  video_url: z
    .string()
    .trim()
    .max(2000)
    .refine((u) => u === "" || /^https:\/\/[^\s]+$/.test(u), "The video address must start with https://"),
});

/** Saves caption and the address of an already-rendered MP4. Editing sends the project back to review. */
export async function saveVideoProject(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("marketing.write");
  const p = saveSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { data: cur } = await db.from("video_projects").select("status").eq("id", p.data.id).maybeSingle();
  if (!cur) return { error: "Project not found." };
  const s = cur.status as VideoStatus;
  if (!["draft", "ready_for_review", "approved", "failed"].includes(s))
    return { error: "This project can't be edited now." };
  const { data: saved, error } = await db
    .from("video_projects")
    .update({
      caption: p.data.caption,
      video_url: p.data.video_url || null,
      status: p.data.video_url ? "ready_for_review" : "draft",
      approved_by: null,
      approved_at: null,
      error: null,
    })
    .eq("id", p.data.id)
    // Not when a colleague published it a moment ago.
    .eq("status", s)
    .select("id");
  if (error || !saved.length) return { error: "Couldn't save. Reload the page and try again." };
  done();
  return { ok: p.data.video_url ? "Saved. Review it, then approve." : "Saved." };
}

const idSchema = z.object({
  id: z.string().uuid(),
  intent: z.enum(["approve", "unapprove", "publish", "schedule"]),
  at: z.string().optional(),
});

/** Approve, un-approve, publish now, or schedule. Only an approved video with a file can reach Facebook. */
export async function reviewVideoProject(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("marketing.write");
  const p = idSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Invalid request." };
  const { id, intent } = p.data;
  const db = await createSupabaseServerClient();
  const { data: cur } = await db.from("video_projects").select("*").eq("id", id).maybeSingle();
  if (!cur) return { error: "Project not found." };
  const status = cur.status as VideoStatus;

  if (intent === "approve") {
    if (!cur.video_url || !canMove(status, "approved"))
      return { error: "Add a video and mark it ready for review first." };
    const { data: moved } = await db
      .from("video_projects")
      .update({ status: "approved", approved_by: ctx.userId, approved_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", status)
      .select("id");
    if (!moved?.length) return { error: "Couldn't save. Reload the page and try again." };
    done();
    return { ok: "Approved. Nothing is posted until you press Publish or Schedule." };
  }
  if (intent === "unapprove") {
    if (!canMove(status, "ready_for_review")) return { error: "Can't change this now." };
    const { data: moved } = await db
      .from("video_projects")
      .update({ status: "ready_for_review", approved_by: null, approved_at: null })
      .eq("id", id)
      .eq("status", status)
      .select("id");
    if (!moved?.length) return { error: "Couldn't save. Reload the page and try again." };
    done();
    return { ok: "Approval removed." };
  }

  // publish / schedule
  if (!facebookConfigured())
    return { error: "Facebook is not connected yet (META_PAGE_ID and META_PAGE_ACCESS_TOKEN are not set)." };
  if (!canPublish({ status, video_url: cur.video_url, approved_by: cur.approved_by }))
    return { error: "Only an approved video can be published." };
  let scheduleAt: Date | undefined;
  if (intent === "schedule") {
    scheduleAt = p.data.at ? new Date(`${p.data.at}:00+06:00`) : undefined;
    if (!scheduleAt || Number.isNaN(scheduleAt.getTime())) return { error: "Pick a date and time (Bangladesh time)." };
  }
  // Claim the project so a double click cannot post twice.
  const { data: claimed } = await db
    .from("video_projects")
    .update({ status: "publishing", error: null })
    .eq("id", id)
    .eq("status", "approved")
    .select("id");
  if (!claimed?.length) return { error: "Already being published." };
  try {
    const { id: postId } = await publishPageVideo({ videoUrl: cur.video_url, description: cur.caption, scheduleAt });
    const { error } = await db
      .from("video_projects")
      .update(
        scheduleAt
          ? { status: "scheduled", facebook_post_id: postId, scheduled_at: scheduleAt.toISOString() }
          : { status: "published", facebook_post_id: postId, published_at: new Date().toISOString() },
      )
      .eq("id", id);
    // It is on Facebook by now, so this must not look like a failure that can be tried again.
    if (error) await noteProblem("media", "save that a video is on Facebook", error);
    done();
    return { ok: scheduleAt ? "Scheduled on Facebook." : "Published to your Facebook Page." };
  } catch (e) {
    const msg = e instanceof FacebookError ? e.message : "Facebook did not accept the video.";
    await db
      .from("video_projects")
      .update({ status: "failed", error: msg.slice(0, 500) })
      .eq("id", id);
    done();
    return { error: msg };
  }
}
