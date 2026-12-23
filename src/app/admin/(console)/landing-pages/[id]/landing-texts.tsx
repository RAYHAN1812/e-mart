"use client";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ElementStyle } from "@/lib/landing/config";
import { LANDING_TEXTS, MAX_LANDING_TEXT, needsText, withText, type LandingTexts } from "@/lib/landing/texts";
import { areaCls } from "./form-bits";
import { TextStyle, withStyle } from "./landing-typography";
import { TEXT_GROUPS } from "./text-fields";

/** Every small text of the page and its order form: the wording on this page, and how it looks. */
export function LandingTextsEditor({
  texts,
  styles,
  canWrite,
  onTexts,
  onStyles,
}: {
  texts: LandingTexts;
  styles: Record<string, ElementStyle>;
  canWrite: boolean;
  onTexts: (next: Record<string, string>) => void;
  onStyles: (next: Record<string, ElementStyle>) => void;
}) {
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const groups = TEXT_GROUPS.map((g) => ({
    ...g,
    fields: g.fields.filter(
      (f) => !q || [f.label, texts[f.key] ?? "", LANDING_TEXTS[f.key]].some((t) => t.toLowerCase().includes(q)),
    ),
  })).filter((g) => g.fields.length);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        These change this page only. A text left empty is not shown, except those the customer needs to finish an order:
        they go back to the standard wording.
      </p>
      <Input
        type="search"
        aria-label="Find a text"
        placeholder="Find a text, for example সর্বমোট"
        value={find}
        onChange={(e) => setFind(e.target.value)}
        // Enter here must not save the page.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      {groups.length ? null : <p className="text-sm">No text matches “{find}”.</p>}
      {groups.map((g) => (
        <details key={g.title} open={q ? true : undefined} className="rounded-lg border" data-text-group={g.title}>
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{g.title}</summary>
          <div className="space-y-4 border-t p-3">
            {g.fields.map((f) => {
              const own = texts[f.key];
              const props = {
                id: `lt-${f.key}`,
                value: own ?? LANDING_TEXTS[f.key],
                maxLength: MAX_LANDING_TEXT,
                disabled: !canWrite,
                "aria-describedby": f.hint ? `lt-${f.key}-hint` : undefined,
                onChange: (e: { target: { value: string } }) => onTexts(withText(texts, f.key, e.target.value)),
                // What staff see here is what the page shows.
                onBlur: () => {
                  if (own !== undefined && !own.trim() && needsText(f.key))
                    onTexts(withText(texts, f.key, LANDING_TEXTS[f.key]));
                },
              };
              return (
                <div key={f.key} className="space-y-1.5" data-text={f.key}>
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <label htmlFor={props.id} className="text-xs font-medium">
                      {f.label}
                    </label>
                    {own === undefined ? null : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={!canWrite}
                        aria-label={`Standard wording: ${f.label}`}
                        onClick={() => onTexts(withText(texts, f.key, LANDING_TEXTS[f.key]))}
                      >
                        <RotateCcw className="mr-1 size-3" aria-hidden /> Standard wording
                      </Button>
                    )}
                  </div>
                  {f.long ? <textarea {...props} className={`${areaCls} min-h-16`} /> : <Input {...props} />}
                  {f.hint ? (
                    <p id={`lt-${f.key}-hint`} className="text-[11px] text-muted-foreground">
                      {f.hint}
                    </p>
                  ) : null}
                  {f.noStyle ? null : (
                    <TextStyle
                      id={`lts-${f.key}`}
                      label={f.label}
                      value={styles[f.key]}
                      canWrite={canWrite}
                      noAlign={f.noAlign}
                      onChange={(st) => onStyles(withStyle(styles, f.key, st))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </details>
      ))}
    </div>
  );
}
