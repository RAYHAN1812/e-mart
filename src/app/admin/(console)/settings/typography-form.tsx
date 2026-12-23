"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { BENGALI_FONTS, ENGLISH_FONTS, FONT_WEIGHTS, type Typography } from "@/lib/typography/catalog";
import { keepValues } from "@/lib/keep-values";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { tryAction } from "@/lib/try-action";
import { resetTypography, saveTypography, type TypographyState } from "./typography-actions";

const select = "h-10 w-full rounded-md border bg-background px-3 text-sm";

/** Fonts for the whole site. The preview loads only the faces you pick, from the same self-hosted files. */
export function TypographyForm({
  active,
  fontClassNames,
  versions,
  readOnly,
}: {
  active: Typography;
  /** CSS classes that define every selectable font's variable, so the preview can show them. */
  fontClassNames: string;
  versions: string;
  readOnly: boolean;
}) {
  const [bn, setBn] = useState<string>(active.bengali ?? "default");
  const [en, setEn] = useState<string>(active.english ?? "default");
  const [state, action, pending] = useActionState<TypographyState, FormData>(
    (s, f) => tryAction(saveTypography(s, f)),
    {},
  );
  useUnsavedWarning(!readOnly && (bn !== (active.bengali ?? "default") || en !== (active.english ?? "default")));
  const [resetting, startReset] = useTransition();
  const [resetMsg, setResetMsg] = useState<TypographyState>({});
  const stack = [en !== "default" && `var(--f-${en})`, bn !== "default" ? `var(--f-${bn})` : "var(--font-body)"]
    .filter(Boolean)
    .join(", ");
  const label = (list: readonly { id: string; label: string }[], id: string | null, fallback: string) =>
    list.find((f) => f.id === id)?.label ?? fallback;
  const msg = resetMsg.ok || resetMsg.error ? resetMsg : state;
  return (
    <form onSubmit={keepValues(action)} className={`space-y-4 ${fontClassNames}`}>
      <input type="hidden" name="versions" value={versions} />
      <p className="text-sm">
        Active now: Bengali{" "}
        <b>{label(BENGALI_FONTS, active.bengali, "Hind Siliguri / Noto Sans Bengali (original)")}</b>, English{" "}
        <b>{label(ENGLISH_FONTS, active.english, "same as Bengali font (original)")}</b>.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          Bengali font
          <select
            name="bengali"
            value={bn}
            onChange={(e) => setBn(e.target.value)}
            disabled={readOnly}
            className={select}
          >
            <option value="default">Original (Hind Siliguri + Noto Sans Bengali)</option>
            {BENGALI_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          English font
          <select
            name="english"
            value={en}
            onChange={(e) => setEn(e.target.value)}
            disabled={readOnly}
            className={select}
          >
            <option value="default">Original (same as Bengali font)</option>
            {ENGLISH_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="space-y-3 rounded-lg border bg-secondary/40 p-4" style={{ fontFamily: stack }}>
        <p className="text-xs text-muted-foreground">Preview (updates as you choose)</p>
        {FONT_WEIGHTS.map((w) => (
          <div key={w} style={{ fontWeight: w }} className="space-y-0.5">
            <p className="text-lg">সদিদ মার্ট: সাশ্রয়ী দামে সেরা পণ্য, সারা দেশে ডেলিভারি। ১২৩৪৫৬৭৮৯০</p>
            <p className="text-lg">Sadid Mart: Shop Smart, Live Better. Cash on delivery, 1234567890. ({w})</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Weights 400, 500, 600 and 700 are loaded where the font has them. Fonts are self-hosted by the site, and only
        the ones you pick are sent to visitors.
      </p>
      {msg.error ? (
        <p role="alert" className="text-sm text-destructive">
          {msg.error}
        </p>
      ) : null}
      {msg.ok ? (
        <p role="status" className="text-sm text-success">
          {msg.ok}
        </p>
      ) : null}
      {!readOnly ? (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || resetting}>
            {pending ? "Saving…" : "Save fonts"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending || resetting}
            onClick={() =>
              startReset(async () => {
                const r = await tryAction(resetTypography(versions));
                setResetMsg(r);
                if (r.error) return;
                setBn("default");
                setEn("default");
              })
            }
          >
            Reset to original
          </Button>
        </div>
      ) : null}
    </form>
  );
}
