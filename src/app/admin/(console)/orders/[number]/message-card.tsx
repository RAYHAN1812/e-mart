"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { openMessage, undoMessage } from "./message-actions";

export type SentInfo = { id: string; title: string; how: string; when: string; toOldNumber: string | null };

/** The text for the order's present status, ready to open in WhatsApp or SMS, and what was already sent. */
export function MessageCard({
  orderId,
  title,
  text,
  already,
}: {
  orderId: string;
  title: string;
  text: string;
  already: SentInfo | null;
}) {
  const [busy, start] = useTransition();
  const [again, setAgain] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  const open = (channel: "whatsapp" | "sms") =>
    start(async () => {
      setError("");
      setLink("");
      const r = await openMessage({ orderId, channel, again }).catch(() => ({
        error: "No connection. Check the internet and try again.",
      }));
      setAgain(false);
      if ("error" in r) return setError(r.error);
      setLink(r.link);
      if (channel === "sms") window.location.href = r.link;
      else window.open(r.link, "_blank", "noopener");
    });
  const undo = (id: string) =>
    start(async () => {
      setLink("");
      const r = await undoMessage(id).catch(() => ({ error: "No connection. Check the internet and try again." }));
      setError(r.error ?? "");
    });

  return (
    <div className="space-y-3">
      <p className="font-medium">{title}</p>
      <p lang="bn" className="rounded-md bg-secondary/60 p-3 break-words whitespace-pre-line">
        {text}
      </p>
      {already && !again ? (
        <div className="space-y-2">
          <p role="status" className="text-success">
            Sent with {already.how}, {already.when}.
            {already.toOldNumber ? ` It went to ${already.toOldNumber}, an earlier number of this order.` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAgain(true)}>
              Send again
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => undo(already.id)}>
              It wasn&apos;t sent
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {again ? (
            <p className="text-warning">The customer already got this message. This sends it once more.</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => open("whatsapp")}>
              {busy ? "Opening…" : "Open in WhatsApp"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => open("sms")}>
              Open as SMS
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                navigator.clipboard.writeText(text).then(
                  () => setCopied(true),
                  () => setError("Couldn't copy. Select the text and copy it by hand."),
                )
              }
            >
              {copied ? "Copied" : "Copy text"}
            </Button>
            {again ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setAgain(false)}>
                Don&apos;t send
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            It opens on this device with the text ready, and you press Send there. Opening it marks it as sent.
          </p>
        </div>
      )}
      {link ? (
        <p className="text-xs">
          Didn&apos;t open?{" "}
          <a href={link} target="_blank" rel="noopener noreferrer" className="text-primary underline">
            Open it here
          </a>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
