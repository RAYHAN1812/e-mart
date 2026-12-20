import type { ElementType } from "react";
import { getSiteContent, slotText } from "@/lib/content/get";
import { slotClass, slotCss } from "@/lib/content/slots";

/**
 * One admin-editable piece of text. Renders nothing when the owner hid it (or an optional slot is empty).
 * Text is always rendered as plain text; the style comes from validated numbers and colours only.
 */
export async function SiteText({
  slot,
  as: Tag = "span",
  className,
}: {
  slot: string;
  as?: ElementType;
  className?: string;
}) {
  const doc = await getSiteContent();
  const text = slotText(doc, slot);
  if (!text) return null;
  const css = slotCss(slot, doc[slot]);
  return (
    <>
      {css ? <style>{css}</style> : null}
      <Tag className={[slotClass(slot), className].filter(Boolean).join(" ")}>{text}</Tag>
    </>
  );
}

/** The text for a slot, for places that need a plain string (placeholders, props). Null when hidden. */
export async function siteTextValue(slot: string): Promise<string | null> {
  return slotText(await getSiteContent(), slot);
}
