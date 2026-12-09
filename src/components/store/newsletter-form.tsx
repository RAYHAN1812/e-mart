"use client";
import { useActionState } from "react";
import { subscribeNewsletter, type NewsletterState } from "@/app/newsletter-actions";
import { Button } from "@/components/ui/button";

export function NewsletterForm() {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribeNewsletter, {});
  if (state.ok) return <p className="text-lg">সাবস্ক্রাইব হয়েছে। নতুন অফার আপনার ইনবক্সে পাবেন।</p>;
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          ইমেইল ঠিকানা
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="আপনার ইমেইল ঠিকানা"
          className="h-12 flex-1 rounded-md border border-primary-foreground/30 bg-primary-foreground/10 px-4 text-base text-primary-foreground outline-none placeholder:text-primary-foreground/60 focus-visible:ring-3 focus-visible:ring-accent/60"
        />
        <Button type="submit" variant="accent" size="lg" disabled={pending}>
          {pending ? "সাবস্ক্রাইব হচ্ছে…" : "সাবস্ক্রাইব করুন"}
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm text-primary-foreground/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-[var(--brand-accent)]" />
        ইমেইলে অফার পেতে রাজি আছি। যেকোনো সময় আনসাবস্ক্রাইব করতে পারব।
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
