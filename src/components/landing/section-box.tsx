import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import type { LandingTheme, LayoutSection } from "@/lib/landing/config";
import { hasBackground, paddingClass, WIDTH_CLASS } from "@/lib/landing/section-style";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

/** Places one section: content width, own background (edge to edge or boxed), padding and which screens show it. */
export function SectionBox({
  section: s,
  theme,
  children,
}: {
  section: Pick<LayoutSection, "id" | "style"> & { type: LayoutSection["type"] | "hero" };
  theme: LandingTheme;
  children: ReactNode;
}) {
  const st = s.style;
  const width = WIDTH_CLASS[st.width === "auto" ? theme.width : st.width];
  const own = hasBackground(st);
  const picture = st.bg_image_path ? mediaUrl(st.bg_image_path, "site-media") : null;
  const color = st.text_color ? ({ color: st.text_color } as CSSProperties) : undefined;
  const backdrop = own ? (
    <>
      {picture ? (
        <Image src={picture} alt="" fill sizes={st.full_bleed ? "100vw" : "1024px"} className="-z-20 object-cover" />
      ) : null}
      <span
        aria-hidden
        data-bg=""
        className="absolute inset-0 -z-10"
        style={{ backgroundColor: st.bg_color ?? "#000000", opacity: picture ? st.bg_overlay / 100 : 1 }}
      />
    </>
  ) : null;
  const visibility = st.show_on === "mobile" ? "sm:hidden" : st.show_on === "desktop" ? "hidden sm:block" : "";
  const isOrder = s.type === "order";
  return (
    <section
      data-sec={s.id}
      data-section={s.type}
      // The order form is always reachable, so its "Order" links and screens setting can't hide it.
      id={isOrder ? "order" : undefined}
      className={cn(
        "relative scroll-mt-4",
        own && st.full_bleed && "isolate",
        (!own || st.full_bleed) && paddingClass(st),
        !isOrder && visibility,
      )}
      style={color}
    >
      {own && st.full_bleed ? backdrop : null}
      <div className={cn("mx-auto w-full px-4", width)}>
        {own && !st.full_bleed ? (
          <div className={cn("relative isolate overflow-hidden rounded-2xl px-4 sm:px-8", paddingClass(st))}>
            {backdrop}
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
