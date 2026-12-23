import { Fragment } from "react";
import Link from "next/link";
import { defaultUiSettings, type UiSettings } from "@/lib/ui-settings/schema";
import { langOf } from "@/lib/bn";
import { cn } from "@/lib/utils";
import { TickerPause } from "./ticker-pause";

const DEFAULT_TEXT =
  "Sadid Mart Online Shop-এ আপনাকে স্বাগতম। বাংলাদেশের বিশ্বস্ত অনলাইন শপ। সারা দেশে ক্যাশ অন ডেলিভারি (৪৮ থেকে ৭২ ঘণ্টার মধ্যে নিশ্চিত ডেলিভারি)। সকাল ১০টা থেকে রাত ১০টা পর্যন্ত।";

/**
 * Headline bar on a brand green band with white text. The text, colours, size, weight, alignment and
 * scrolling come from admin Settings > Homepage announcement; without a text there, the lines of the "Announcement
 * bar" in admin Content follow each other, and without those a built-in welcome line shows. The hotline is the shop
 * phone in admin Settings.
 */
export function AnnouncementBar({
  lines,
  phone,
  ticker = defaultUiSettings.ticker,
}: {
  lines: { text: string; href?: string | null }[];
  phone?: string | null;
  ticker?: UiSettings["ticker"];
}) {
  if (ticker.hidden) return null;
  const hotline = ticker.showHotline && phone;
  const shown = lines.length ? lines : [{ text: DEFAULT_TEXT, href: null }];
  /** `copy`: the second run of the text that makes the loop seamless. It can't be reached with the keyboard. */
  const line = (copy = false) => (
    <span
      className={cn("inline-flex items-center gap-2", ticker.scroll ? "mx-10 shrink-0 whitespace-nowrap" : "flex-wrap")}
    >
      {shown.map(({ text, href }, i) => (
        <Fragment key={i}>
          {i ? <span aria-hidden="true">•</span> : null}
          {href ? (
            <Link
              href={href}
              lang={langOf(text)}
              tabIndex={copy ? -1 : undefined}
              className="underline-offset-2 hover:underline"
            >
              {text}
            </Link>
          ) : (
            <span lang={langOf(text)}>{text}</span>
          )}
        </Fragment>
      ))}
      {hotline ? (
        <a
          href={`tel:${phone}`}
          tabIndex={copy ? -1 : undefined}
          className="font-bold underline-offset-2 hover:underline"
        >
          <span lang="bn">হটলাইন:</span> {phone}
        </a>
      ) : null}
    </span>
  );
  const custom = ticker.color || ticker.bg;
  return (
    <aside
      aria-label="Announcement"
      className={cn("relative overflow-hidden", !custom && "bg-primary text-primary-foreground")}
      style={custom ? { backgroundColor: ticker.bg ?? undefined, color: ticker.color ?? undefined } : undefined}
    >
      <div
        className={cn(
          "ann-text mx-auto flex min-h-10 max-w-[1440px] items-center overflow-hidden leading-snug sm:min-h-11",
          ticker.bold ? "font-semibold" : "font-normal",
          !ticker.scroll && "px-4 py-2 sm:px-6",
          !ticker.scroll &&
            (ticker.align === "left"
              ? "justify-start text-left"
              : ticker.align === "right"
                ? "justify-end text-right"
                : "justify-center text-center"),
        )}
        style={
          {
            "--ann-size-m": `${ticker.sizeMobile}px`,
            "--ann-size-d": `${ticker.sizeDesktop}px`,
          } as React.CSSProperties
        }
      >
        {ticker.scroll ? (
          <div className="announcement-track flex w-max" style={{ animationDuration: `${ticker.speed}s` }}>
            {line()}
            <span aria-hidden="true" className="flex">
              {line(true)}
            </span>
          </div>
        ) : (
          line()
        )}
      </div>
      {ticker.scroll ? <TickerPause /> : null}
    </aside>
  );
}
