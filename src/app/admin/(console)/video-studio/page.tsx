import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, field, submitBtn } from "@/components/admin/action-form";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { facebookConfigured } from "@/lib/video/facebook";
import { statusLabels, type VideoStatus } from "@/lib/video/status";
import { createVideoProject, reviewVideoProject, saveVideoProject } from "./actions";

export const metadata: Metadata = { title: "Video studio" };

export default function VideoStudioPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Video studio</h1>
        <p className="text-sm text-muted-foreground">
          Plan a product video, attach the finished MP4, review it, then publish to your Facebook Page. Nothing is
          posted without your approval and an explicit Publish or Schedule click.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Studio />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  title: string;
  caption: string;
  language: string;
  duration_seconds: number;
  aspect_ratio: string;
  video_url: string | null;
  status: VideoStatus;
  scheduled_at: string | null;
  facebook_post_id: string | null;
  error: string | null;
  products: { name: string } | null;
};

const label = "grid gap-1 text-xs text-muted-foreground";
const ghost = "inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-muted disabled:opacity-50";

async function Studio() {
  const ctx = await requirePermission("marketing.read");
  const canWrite = can(ctx, "marketing.write");
  const db = await createSupabaseServerClient();
  const [{ data: rows, error }, { data: products }] = await Promise.all([
    db
      .from("video_projects")
      .select(
        "id,title,caption,language,duration_seconds,aspect_ratio,video_url,status,scheduled_at,facebook_post_id,error,products(name)",
      )
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Row[]>(),
    db.from("products").select("id,name").order("name").limit(300),
  ]);
  if (error) {
    return (
      <p className="rounded-md border p-4 text-sm text-muted-foreground">
        The video studio table is not set up yet. Apply the migration 20261217000200_video_studio.sql first.
      </p>
    );
  }
  const fb = facebookConfigured();
  return (
    <div className="space-y-4">
      <p className={`rounded-md border p-3 text-sm ${fb ? "" : "text-muted-foreground"}`}>
        Facebook Page:{" "}
        {fb
          ? "credentials are set (not yet verified with a real post)."
          : "not connected. Add META_PAGE_ID and META_PAGE_ACCESS_TOKEN in Vercel to enable publishing."}
      </p>
      {canWrite ? (
        <ActionForm action={createVideoProject} resetOnSuccess className="rounded-lg border p-4">
          <h2 className="font-medium">New video project</h2>
          <div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label className={label}>
              Title
              <input name="title" required className={field} />
            </label>
            <label className={label}>
              Product
              <select name="product_id" className={field} defaultValue="">
                <option value="">No product</option>
                {(products ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Language
              <select name="language" className={field} defaultValue="bn">
                <option value="bn">Bangla</option>
                <option value="en">English</option>
                <option value="banglish">Banglish</option>
              </select>
            </label>
            <label className={label}>
              Length (seconds)
              <input name="duration_seconds" type="number" min={5} max={90} defaultValue={15} className={field} />
            </label>
            <label className={label}>
              Shape
              <select name="aspect_ratio" className={field} defaultValue="9:16">
                <option value="9:16">Vertical 9:16</option>
                <option value="1:1">Square 1:1</option>
                <option value="16:9">Wide 16:9</option>
              </select>
            </label>
            <label className={label}>
              Style
              <input name="style" placeholder="clean" className={field} />
            </label>
            <label className={`${label} sm:col-span-2 lg:col-span-3`}>
              Caption
              <textarea name="caption" rows={3} maxLength={2000} className={`${field} h-auto py-2`} />
            </label>
            <button type="submit" className={submitBtn}>
              Create
            </button>
          </div>
        </ActionForm>
      ) : null}
      {(rows ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No video projects yet.</p> : null}
      {(rows ?? []).map((r) => (
        <article key={r.id} className="space-y-3 rounded-lg border p-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-medium">{r.title}</h2>
              <p className="text-xs text-muted-foreground">
                {r.products?.name ?? "No product"} · {r.language} · {r.duration_seconds}s · {r.aspect_ratio}
              </p>
            </div>
            <span className="rounded-full border px-2 py-0.5 text-xs">{statusLabels[r.status]}</span>
          </header>
          {r.error ? <p className="text-sm text-destructive">{r.error}</p> : null}
          {r.video_url ? (
            <video src={r.video_url} controls preload="none" className="max-h-80 rounded-md border" />
          ) : null}
          {r.facebook_post_id ? (
            <p className="text-xs text-muted-foreground">Facebook post id: {r.facebook_post_id}</p>
          ) : null}
          {canWrite && !["published", "scheduled", "publishing"].includes(r.status) ? (
            <ActionForm action={saveVideoProject}>
              <input type="hidden" name="id" value={r.id} />
              <label className={label}>
                Video file address (https link to the finished MP4)
                <input
                  name="video_url"
                  defaultValue={r.video_url ?? ""}
                  placeholder="https://…/video.mp4"
                  className={field}
                />
              </label>
              <label className={label}>
                Caption
                <textarea
                  name="caption"
                  rows={3}
                  maxLength={2000}
                  defaultValue={r.caption}
                  className={`${field} h-auto py-2`}
                />
              </label>
              <button type="submit" className={ghost}>
                Save and send to review
              </button>
            </ActionForm>
          ) : null}
          {canWrite && r.status === "ready_for_review" ? (
            <ActionForm action={reviewVideoProject}>
              <input type="hidden" name="id" value={r.id} />
              <button name="intent" value="approve" className={submitBtn}>
                Approve this video
              </button>
            </ActionForm>
          ) : null}
          {canWrite && r.status === "approved" ? (
            <div className="space-y-2">
              <ActionForm action={reviewVideoProject} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={r.id} />
                <button name="intent" value="publish" className={submitBtn}>
                  Publish to Facebook now
                </button>
                <button name="intent" value="unapprove" className={ghost}>
                  Remove approval
                </button>
              </ActionForm>
              <ActionForm action={reviewVideoProject} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={r.id} />
                <label className={label}>
                  Schedule (Bangladesh time)
                  <input type="datetime-local" name="at" required className={field} />
                </label>
                <button name="intent" value="schedule" className={ghost}>
                  Schedule on Facebook
                </button>
              </ActionForm>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}
