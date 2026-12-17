export const videoStatuses = [
  "draft",
  "generating",
  "ready_for_review",
  "approved",
  "scheduled",
  "publishing",
  "published",
  "failed",
] as const;
export type VideoStatus = (typeof videoStatuses)[number];

/** Which status can follow which. "publishing" is the short lock held while Facebook is called. */
const next: Record<VideoStatus, VideoStatus[]> = {
  draft: ["generating", "ready_for_review", "failed"],
  generating: ["ready_for_review", "failed"],
  ready_for_review: ["approved", "draft"],
  approved: ["publishing", "ready_for_review"],
  publishing: ["published", "scheduled", "failed"],
  scheduled: ["published", "failed", "approved"],
  failed: ["draft", "ready_for_review"],
  published: [],
};

export const canMove = (from: VideoStatus, to: VideoStatus) => next[from].includes(to);

export const statusLabels: Record<VideoStatus, string> = {
  draft: "Draft",
  generating: "Generating",
  ready_for_review: "Ready for review",
  approved: "Approved",
  scheduled: "Scheduled on Facebook",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
};

/** A video may go to Facebook only when a person approved it and it has a video file. */
export function canPublish(p: { status: VideoStatus; video_url: string | null; approved_by: string | null }) {
  return p.status === "approved" && !!p.video_url && !!p.approved_by;
}
