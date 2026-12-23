"use client";
import { Eye, Save, Trash2 } from "lucide-react";
import { createContext, useContext } from "react";
import { Button } from "@/components/ui/button";
import { showToast } from "@/lib/stores/toast";

/** What the action rows need from the form around them. */
export const PanelContext = createContext({ canWrite: false, canSave: false, pending: false });

/** Brings one part of the page into view in the live preview, unsaved changes included. */
function showInPreview(target: string) {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[title="Live preview of the page"]');
  const part = frame?.contentDocument?.querySelector(target);
  if (!frame || !part) return showToast({ title: "This part has nothing to show yet, or it is turned off." });
  // On phones the preview is below the editor, so bring it on screen first.
  frame.scrollIntoView({ block: "center" });
  const view = frame.contentWindow!;
  view.scrollTo({ top: view.scrollY + part.getBoundingClientRect().top - 16, behavior: "smooth" });
}

/** The same row on top of every part of the editor: show or hide, preview, save, delete. */
export function PanelActions({
  name,
  preview,
  shown,
  onShow,
  onDelete,
  deleteLabel = "Delete",
}: {
  name: string;
  /** Where the part is on the page. */
  preview?: string;
  shown?: boolean;
  onShow?: (on: boolean) => void;
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  const { canWrite, canSave, pending } = useContext(PanelContext);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`${name}: actions`}>
      {onShow ? (
        <label className="mr-1 inline-flex min-h-8 items-center gap-1.5 text-xs font-medium">
          <input
            type="checkbox"
            className="accent-primary"
            checked={shown}
            disabled={!canWrite}
            aria-label={`Show ${name} on the page`}
            onChange={(e) => onShow(e.target.checked)}
          />
          Show
        </label>
      ) : null}
      {preview ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          aria-label={`Preview ${name}`}
          onClick={() => showInPreview(preview)}
        >
          <Eye className="mr-1 size-3.5" aria-hidden /> Preview
        </Button>
      ) : null}
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="h-8"
        aria-label={`Save ${name}`}
        disabled={!canSave || pending}
      >
        <Save className="mr-1 size-3.5" aria-hidden /> {pending ? "Saving…" : "Save"}
      </Button>
      {onDelete ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-destructive"
          aria-label={`${deleteLabel} ${name}`}
          disabled={!canWrite || pending}
          onClick={onDelete}
        >
          <Trash2 className="mr-1 size-3.5" aria-hidden /> {deleteLabel}
        </Button>
      ) : null}
    </div>
  );
}
