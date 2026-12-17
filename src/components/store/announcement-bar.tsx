const DEFAULT_TEXT =
  "Sadid Mart Online Shop-এ আপনাকে স্বাগতম। বাংলাদেশের বিশ্বস্ত অনলাইন শপ। সারা দেশে ক্যাশ অন ডেলিভারি (৪৮ থেকে ৭২ ঘণ্টার মধ্যে নিশ্চিত ডেলিভারি)। সকাল ১০টা থেকে রাত ১০টা পর্যন্ত।";

/**
 * Scrolling headline bar. The text is the "Announcement bar" banner in admin Content (a built-in
 * line until one is added); the hotline number comes from the shop phone in admin Settings.
 */
export function AnnouncementBar({ text, phone }: { text?: string; phone?: string | null }) {
  const line = (
    <span className="mx-8 inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <span>{text ?? DEFAULT_TEXT}</span>
      {phone ? (
        <a href={`tel:${phone}`} className="font-semibold hover:underline">
          হটলাইন: {phone}
        </a>
      ) : null}
    </span>
  );
  return (
    <aside aria-label="Announcement" className="group overflow-hidden border-y border-black/30 bg-white text-black">
      <div className="mx-auto flex min-h-10 max-w-[1440px] items-center overflow-hidden text-xs font-medium sm:text-sm">
        <div className="flex w-max animate-[pasara-marquee_45s_linear_infinite] group-hover:[animation-play-state:paused] motion-reduce:animate-none">
          {line}
          <span aria-hidden="true" className="flex">
            {line}
          </span>
        </div>
      </div>
    </aside>
  );
}
