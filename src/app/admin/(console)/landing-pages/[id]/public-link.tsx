"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { showToast } from "@/lib/stores/toast";

/** The address customers use for a published landing page, to copy or open. */
export function PublicLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast({ title: "Couldn't copy. Select the link and copy it by hand." });
    }
  };
  return (
    <div
      role="group"
      aria-label="Public link"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-2.5 text-sm"
    >
      <p className="min-w-0">
        <span className="font-semibold">Public link: </span>
        <span className="break-all select-all">{url}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          {copied ? <Check className="mr-1.5 size-3.5" /> : <Copy className="mr-1.5 size-3.5" />}
          {copied ? "Copied" : "Copy Link"}
        </Button>
        <Button asChild type="button" variant="outline" size="sm">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-1.5 size-3.5" />
            Open Published Page
          </a>
        </Button>
      </div>
    </div>
  );
}
