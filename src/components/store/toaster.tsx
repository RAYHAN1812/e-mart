"use client";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, X } from "lucide-react";
import { dismissToast, useToasts } from "@/lib/stores/toast";

export function Toaster() {
  const toasts = useToasts();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex w-full max-w-sm animate-in items-center gap-3 rounded-2xl border bg-background p-3 pr-2 shadow-[0_24px_60px_-20px_rgb(0_60_38/0.45)] duration-300 fade-in-0 slide-in-from-bottom-4"
        >
          {t.image ? (
            <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-surface">
              <Image src={t.image} alt="" fill sizes="48px" className="object-cover" />
            </span>
          ) : (
            <CheckCircle2 className="size-6 shrink-0 text-success" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t.title}</p>
            {t.body ? <p className="truncate text-xs text-muted-foreground">{t.body}</p> : null}
          </div>
          {t.href ? (
            <Link
              href={t.href}
              onClick={() => dismissToast(t.id)}
              className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {t.action ?? "দেখুন"}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="বন্ধ করুন"
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
