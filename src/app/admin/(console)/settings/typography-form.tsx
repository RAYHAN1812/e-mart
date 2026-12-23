"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  BENGALI_FONTS,
  ENGLISH_FONTS,
  FONT_WEIGHTS,
  LOOK_LIMITS,
  lookFont,
  TEXT_ROLES,
  type LookField,
  type RoleId,
  type TextLook,
  type TextLooks,
  type Typography,
} from "@/lib/typography/catalog";
import { keepValues } from "@/lib/keep-values";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { tryAction } from "@/lib/try-action";
import { whenLive } from "@/lib/when-live";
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
  const [looks, setLooks] = useState<TextLooks>(active.styles ?? {});
  const [resetMsg, setResetMsg] = useState<TypographyState>({});
  const [state, action, pending] = useActionState<TypographyState, FormData>(async (s, f) => {
    setResetMsg({});
    return whenLive(await tryAction(saveTypography(s, f)));
  }, {});
  const dirty =
    bn !== (active.bengali ?? "default") || en !== (active.english ?? "default") || !sameLooks(looks, active.styles);
  useUnsavedWarning(!readOnly && dirty);
  const [resetting, startReset] = useTransition();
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
      <input type="hidden" name="styles" value={JSON.stringify(looks)} readOnly />
      <div className="space-y-2">
        <p className="text-sm font-medium">Kinds of text</p>
        <p className="text-xs text-muted-foreground">
          An empty box keeps the original look. Texts with their own look, such as cards on All Products, website texts
          and landing pages, keep it.
        </p>
        {TEXT_ROLES.map((role) => (
          <RoleLook
            key={role.id}
            role={role}
            look={looks[role.id] ?? {}}
            siteFont={stack}
            readOnly={readOnly}
            onChange={(look) => setLooks((all) => ({ ...all, [role.id]: look }))}
          />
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
            disabled={pending || resetting || !dirty}
            onClick={() => {
              setBn(active.bengali ?? "default");
              setEn(active.english ?? "default");
              setLooks(active.styles ?? {});
            }}
          >
            Undo changes
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending || resetting}
            onClick={() =>
              startReset(async () => {
                const r = await whenLive(await tryAction(resetTypography(versions)));
                setResetMsg(r);
                if (r.error) return;
                setBn("default");
                setEn("default");
                setLooks({});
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

const sameLooks = (a: TextLooks, b: TextLooks = {}) =>
  TEXT_ROLES.every(({ id, fields }) =>
    (fields as readonly LookField[]).every((f) => (a[id]?.[f] ?? null) === (b[id]?.[f] ?? null)),
  );

const SAMPLE: Record<RoleId, string> = {
  pageTitle: "All products সব পণ্য",
  heading: "New arrivals নতুন পণ্য",
  body: "Cash on delivery across Bangladesh. সারা দেশে ক্যাশ অন ডেলিভারি।",
  productTitle: "Glass Water Bottle কাচের পানির বোতল",
  price: "৳1,290",
  button: "অর্ডার করুন Order now",
};
const NUMBERS: [Extract<LookField, keyof typeof LOOK_LIMITS>, string][] = [
  ["sizeDesktop", "Size on computers (px)"],
  ["sizeMobile", "Size on phones (px)"],
  ["lineHeight", "Line height (%)"],
  ["letterSpacing", "Letter spacing (% of the size)"],
];

/** The look of one kind of text, with a sample that follows every change. */
function RoleLook({
  role,
  look,
  siteFont,
  readOnly,
  onChange,
}: {
  role: (typeof TEXT_ROLES)[number];
  look: TextLook;
  siteFont: string;
  readOnly: boolean;
  onChange: (l: TextLook) => void;
}) {
  const has = (f: LookField) => (role.fields as readonly LookField[]).includes(f);
  const set = (f: LookField, v: TextLook[LookField]) => {
    const next = { ...look, [f]: v };
    if (v === undefined) delete next[f];
    onChange(next);
  };
  const changed = Object.keys(look).length;
  const sample = (size: number | undefined, normal: number) => (
    <p
      style={{
        fontFamily: look.font ? lookFont(look.font) : siteFont,
        fontSize: size ?? normal,
        fontWeight: look.weight,
        lineHeight: look.lineHeight ? look.lineHeight / 100 : undefined,
        letterSpacing: look.letterSpacing != null ? `${look.letterSpacing / 100}em` : undefined,
        textAlign: look.align,
        color: look.color,
      }}
      className="break-words"
    >
      {SAMPLE[role.id]}
    </p>
  );
  const normal = { pageTitle: 36, heading: 24, body: 16, productTitle: 24, price: 30, button: 16 }[role.id];
  return (
    <details className="rounded-md border">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
        {role.label}
        {changed ? <span className="ml-2 text-xs font-normal text-muted-foreground">changed</span> : null}
      </summary>
      <fieldset disabled={readOnly} className="grid min-w-0 gap-3 border-t p-3 sm:grid-cols-3">
        <legend className="sr-only">{role.label}</legend>
        <p className="text-xs text-muted-foreground sm:col-span-3">{role.hint}</p>
        {has("font") ? (
          <label className="grid content-start gap-1 text-xs">
            Font
            <select
              className={select}
              value={look.font ?? ""}
              onChange={(e) => set("font", e.target.value || undefined)}
            >
              <option value="">Same as the website</option>
              {[...BENGALI_FONTS, ...ENGLISH_FONTS].map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {has("weight") ? (
          <label className="grid content-start gap-1 text-xs">
            Weight
            <select
              className={select}
              value={look.weight ?? ""}
              onChange={(e) => set("weight", Number(e.target.value) || undefined)}
            >
              <option value="">Original</option>
              {FONT_WEIGHTS.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
        ) : null}
        {has("align") ? (
          <label className="grid content-start gap-1 text-xs">
            Alignment
            <select
              className={select}
              value={look.align ?? ""}
              onChange={(e) => set("align", (e.target.value || undefined) as TextLook["align"])}
            >
              <option value="">Original</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
        ) : null}
        {NUMBERS.filter(([f]) => has(f)).map(([f, text]) => (
          <label key={f} className="grid content-start gap-1 text-xs">
            {text}
            <input
              type="number"
              className={select}
              min={LOOK_LIMITS[f][0]}
              max={LOOK_LIMITS[f][1]}
              placeholder="Original"
              value={look[f] ?? ""}
              onChange={(e) => set(f, e.target.value === "" ? undefined : e.target.valueAsNumber)}
            />
          </label>
        ))}
        {has("color") ? (
          <div className="grid content-start gap-1 text-xs">
            Colour
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={`${role.label} colour`}
                disabled={!look.color}
                value={look.color ?? "#000000"}
                onChange={(e) => set("color", e.target.value)}
                className="h-9 w-14 rounded border"
              />
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={!look.color}
                  onChange={(e) => set("color", e.target.checked ? undefined : "#1a1a1a")}
                />
                Original
              </label>
            </div>
          </div>
        ) : null}
        <div className="grid min-w-0 gap-3 rounded border bg-background p-3 sm:col-span-3 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1 text-xs text-muted-foreground">Computer</p>
            {sample(look.sizeDesktop, normal)}
          </div>
          <div className="min-w-0">
            <p className="mb-1 text-xs text-muted-foreground">Phone</p>
            {sample(look.sizeMobile, role.id === "pageTitle" ? 30 : normal)}
          </div>
        </div>
        {changed ? (
          <div className="sm:col-span-3">
            <Button type="button" size="sm" variant="outline" onClick={() => onChange({})}>
              Reset {role.label.toLowerCase()}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </details>
  );
}
