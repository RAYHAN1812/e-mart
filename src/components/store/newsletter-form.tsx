"use client";
import { useActionState } from "react";
import { subscribeNewsletter, type NewsletterState } from "@/app/newsletter-actions";
import { Trap } from "@/components/store/trap";
import { Button } from "@/components/ui/button";

export function NewsletterForm() {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribeNewsletter, {});
  if (state.ok) return <p className="text-lg">Subscribed. You’ll get new offers in your inbox.</p>;
  return (
    <form action={action} className="relative grid gap-3">
      <Trap />
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Your email address"
          className="h-12 flex-1 rounded-md border border-primary-foreground/30 bg-primary-foreground/10 px-4 text-base text-primary-foreground outline-none placeholder:text-primary-foreground/60 focus-visible:ring-3 focus-visible:ring-accent/60"
        />
        <Button type="submit" variant="accent" size="lg" disabled={pending}>
          {pending ? "Subscribing…" : "Subscribe"}
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm text-primary-foreground/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-[var(--brand-accent)]" />I agree
        to receive offers by email. I can unsubscribe at any time.
      </label>
      {state.error ? (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
