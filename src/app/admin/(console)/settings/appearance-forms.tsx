"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { defaultBrand, type Brand } from "@/config/brand";
import { colourProblem, contrastRatio } from "@/lib/brand/theme";
import { defaultUiSettings, FOOTER_CONTRAST, type UiSettings } from "@/lib/ui-settings/defaults";
import type { SiteLink } from "@/lib/ui-settings/schema";
import { saveThemeSettings } from "./actions";
import { Area, F, field, Group, SettingsForm, Switch, useTouch } from "./settings-form";
import { saveFooterSettings, saveHeaderSettings } from "./ui-actions";

type Colors = Brand["colors"];
const swatch = "h-9 w-14 cursor-pointer rounded border disabled:cursor-not-allowed";

/** Puts every box of a form back to what the shop started with. Nothing changes on the website before saving. */
function StartOver({ onClick }: { onClick: () => void }) {
  const touch = useTouch();
  return (
    <div className="sm:col-span-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          onClick();
          touch();
        }}
      >
        Use the default settings
      </Button>
    </div>
  );
}

const COLOURS: { k: keyof Colors; label: string; hint: string }[] = [
  { k: "primary", label: "Main colour", hint: "Menu bar, footer, links and prices" },
  { k: "primaryForeground", label: "Text on the main colour", hint: "Menu bar and footer text" },
  { k: "accent", label: "Button colour", hint: "Order buttons and highlights" },
  { k: "accentForeground", label: "Button text", hint: "Text on order buttons" },
  { k: "surface", label: "Page background", hint: "Behind the cards" },
  { k: "panel", label: "Card background", hint: "Header, cards and boxes" },
  { k: "ink", label: "Main text", hint: "Titles and normal text" },
  { k: "muted", label: "Secondary text", hint: "Notes, dates and small text" },
  { k: "border", label: "Borders", hint: "Lines around cards and boxes" },
  { k: "sale", label: "Sale price", hint: "Discounts and reduced prices" },
];

export function ColoursForm({ brand, versions, readOnly }: { brand: Brand; versions: string; readOnly: boolean }) {
  return (
    <SettingsForm action={saveThemeSettings} versions={versions} label="Save colours" readOnly={readOnly}>
      <ColourFields colors={brand.colors} />
    </SettingsForm>
  );
}

function ColourFields({ colors }: { colors: Colors }) {
  const [c, setC] = useState(colors);
  const problem = colourProblem(c);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:col-span-2 lg:grid-cols-3">
        {COLOURS.map(({ k, label, hint }) => (
          <label key={k} className="flex min-w-0 items-center gap-2 text-sm">
            <input
              type="color"
              name={k}
              value={c[k]}
              onChange={(e) => setC({ ...c, [k]: e.target.value })}
              className={`${swatch} shrink-0`}
            />
            <span className="min-w-0">
              {label}
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      <Preview>
        <div style={{ backgroundColor: c.surface, color: c.ink }} className="text-sm">
          <p style={{ backgroundColor: c.primary, color: c.primaryForeground }} className="px-4 py-2">
            Menu bar and footer
          </p>
          <div
            style={{ backgroundColor: c.panel, border: `1px solid ${c.border}` }}
            className="m-4 max-w-64 space-y-1.5 rounded-lg p-3"
          >
            <p className="font-medium">Product name</p>
            <p style={{ color: c.muted }}>A short note</p>
            <p>
              <b style={{ color: c.primary }}>৳990</b>{" "}
              <span style={{ backgroundColor: c.sale, color: "#FFFFFF" }} className="rounded px-1.5 py-0.5 text-xs">
                20% off
              </span>
            </p>
            <p
              lang="bn"
              style={{ backgroundColor: c.accent, color: c.accentForeground }}
              className="rounded-md py-2 text-center font-semibold"
            >
              অর্ডার করুন
            </p>
          </div>
        </div>
      </Preview>
      <p className={problem ? "text-sm text-destructive sm:col-span-2" : "text-xs text-muted-foreground sm:col-span-2"}>
        {problem ?? "All texts are easy to read in these colours."}
      </p>
      <StartOver onClick={() => setC(defaultBrand.colors)} />
    </>
  );
}

function Preview({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 sm:col-span-2">
      <p className="mb-1 text-xs text-muted-foreground">Preview (updates as you choose)</p>
      <div className="overflow-hidden rounded-md border">{children}</div>
    </div>
  );
}

/** A colour that follows the shop's own colours until staff pick another one. */
function OwnColour({
  name,
  label,
  value,
  standard,
  onChange,
}: {
  name: string;
  label: string;
  value: string | null;
  standard: string;
  onChange: (v: string | null) => void;
}) {
  return (
    <div className="grid gap-1 text-sm">
      {label}
      <div className="flex items-center gap-2">
        <input
          type="color"
          name={name}
          aria-label={label}
          value={value ?? standard}
          disabled={value === null}
          onChange={(e) => onChange(e.target.value)}
          className={swatch}
        />
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            name={`${name}_default`}
            checked={value === null}
            onChange={(e) => onChange(e.target.checked ? null : standard)}
          />
          Default
        </label>
      </div>
    </div>
  );
}

function Num({
  label,
  hint,
  name,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint?: string;
  name: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <F
      label={label}
      hint={hint}
      type="number"
      name={name}
      min={min}
      max={max}
      required
      value={Number.isNaN(value) ? "" : value}
      onChange={(e) => onChange(e.target.valueAsNumber)}
    />
  );
}

/** Links in the order visitors see them. They travel to the server as one hidden field. */
function Links({ name, label, value, onChange }: LinksProps) {
  const touch = useTouch();
  const change = (next: SiteLink[]) => {
    onChange(next);
    touch();
  };
  const set = (i: number, part: Partial<SiteLink>) => change(value.map((l, at) => (at === i ? { ...l, ...part } : l)));
  const move = (i: number, by: number) => {
    const next = [...value];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    change(next);
  };
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:col-span-2">
      <p className="text-sm">{label}</p>
      <input type="hidden" name={name} value={JSON.stringify(value)} readOnly />
      {value.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input
            className={field}
            aria-label={`Text of link ${i + 1}`}
            placeholder="Text"
            maxLength={40}
            value={l.label}
            onChange={(e) => set(i, { label: e.target.value })}
          />
          <input
            className={`${field} max-sm:col-start-1`}
            aria-label={`Address of link ${i + 1}`}
            placeholder="/offers"
            maxLength={300}
            value={l.url}
            onChange={(e) => set(i, { url: e.target.value })}
          />
          <div className="flex gap-1 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 max-sm:flex-col">
            <Button type="button" size="sm" variant="outline" disabled={!i} onClick={() => move(i, -1)}>
              <span aria-hidden="true">↑</span>
              <span className="sr-only">Move link {i + 1} up</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={i === value.length - 1}
              onClick={() => move(i, 1)}
            >
              <span aria-hidden="true">↓</span>
              <span className="sr-only">Move link {i + 1} down</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => change(value.filter((_, at) => at !== i))}
              aria-label={`Remove link ${i + 1}`}
            >
              Remove
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={value.length >= 10}
          onClick={() => change([...value, { label: "", url: "/" }])}
        >
          Add a link
        </Button>
      </div>
    </div>
  );
}
type LinksProps = { name: string; label: string; value: SiteLink[]; onChange: (v: SiteLink[]) => void };

type Props = { ui: UiSettings; brand: Brand; versions: string; readOnly: boolean };

export function HeaderForm({ navLinks, ...p }: Props & { navLinks: SiteLink[] }) {
  return (
    <SettingsForm action={saveHeaderSettings} versions={p.versions} label="Save header" readOnly={p.readOnly}>
      <HeaderFields
        header={{ ...p.ui.header, links: p.ui.header.links ?? navLinks }}
        brand={p.brand}
        navLinks={navLinks}
      />
    </SettingsForm>
  );
}

type HeaderState = Omit<UiSettings["header"], "links"> & { links: SiteLink[] };

function HeaderFields({ header, brand, navLinks }: { header: HeaderState; brand: Brand; navLinks: SiteLink[] }) {
  const [h, setH] = useState(header);
  const set = (part: Partial<HeaderState>) => setH((now) => ({ ...now, ...part }));
  const c = brand.colors;
  const [bg, fg] = [h.bg ?? c.panel, h.color ?? c.ink];
  const [navBg, navFg] = [h.navBg ?? c.primary, h.navColor ?? c.primaryForeground];
  const unreadable = contrastRatio(bg, fg) < 4.5 || contrastRatio(navBg, navFg) < 4.5;
  return (
    <>
      <Switch
        name="shown"
        checked={!h.hidden}
        onChange={(e) => set({ hidden: !e.target.checked })}
        label="Show the header"
      />
      <Switch
        name="sticky"
        checked={h.sticky}
        onChange={(e) => set({ sticky: e.target.checked })}
        label="Keep the header in sight while scrolling"
      />
      <Switch
        name="search"
        checked={h.search}
        onChange={(e) => set({ search: e.target.checked })}
        label="Show the search box"
      />
      <Switch
        name="nav"
        checked={h.nav}
        onChange={(e) => set({ nav: e.target.checked })}
        label="Show the menu bar on computers"
      />
      <Switch
        name="categories"
        checked={h.categories}
        onChange={(e) => set({ categories: e.target.checked })}
        label="Show categories in the menu bar"
      />
      <Switch
        name="bottomMenu"
        checked={h.bottomMenu}
        onChange={(e) => set({ bottomMenu: e.target.checked })}
        label="Show the menu at the bottom of the screen on phones"
      />
      <Group title="Header colours">
        <OwnColour name="bg" label="Background" value={h.bg} standard={c.panel} onChange={(v) => set({ bg: v })} />
        <OwnColour name="color" label="Text" value={h.color} standard={c.ink} onChange={(v) => set({ color: v })} />
        <OwnColour
          name="navBg"
          label="Menu bar background"
          value={h.navBg}
          standard={c.primary}
          onChange={(v) => set({ navBg: v })}
        />
        <OwnColour
          name="navColor"
          label="Menu bar text"
          value={h.navColor}
          standard={c.primaryForeground}
          onChange={(v) => set({ navColor: v })}
        />
      </Group>
      <Group title="Logo, height and layout" hint="The logo picture is changed in General.">
        <Num
          label="Logo size on computers (%)"
          name="logoDesktop"
          min={50}
          max={200}
          value={h.logoDesktop}
          onChange={(n) => set({ logoDesktop: n })}
        />
        <Num
          label="Logo size on phones (%)"
          name="logoMobile"
          min={50}
          max={160}
          value={h.logoMobile}
          onChange={(n) => set({ logoMobile: n })}
        />
        <Num
          label="Height on computers (px)"
          hint="0 follows the logo and search box."
          name="heightDesktop"
          min={0}
          max={160}
          value={h.heightDesktop}
          onChange={(n) => set({ heightDesktop: n })}
        />
        <Num
          label="Height on phones (px)"
          hint="0 follows the logo."
          name="heightMobile"
          min={0}
          max={120}
          value={h.heightMobile}
          onChange={(n) => set({ heightMobile: n })}
        />
        <label className="grid content-start gap-1 text-sm">
          Logo position
          <select
            className={field}
            name="layout"
            value={h.layout}
            onChange={(e) => set({ layout: e.target.value as HeaderState["layout"] })}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
          </select>
        </label>
        <label className="grid content-start gap-1 text-sm">
          Menu bar links
          <select
            className={field}
            name="navAlign"
            value={h.navAlign}
            onChange={(e) => set({ navAlign: e.target.value as HeaderState["navAlign"] })}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </Group>
      <Links
        name="links"
        label="Menu links (after the categories, and in the phone menu)"
        value={h.links}
        onChange={(links) => set({ links })}
      />
      <Preview>
        {h.hidden ? (
          <p className="p-4 text-sm text-muted-foreground">The header is hidden.</p>
        ) : (
          <>
            <div
              className={`flex items-center gap-4 px-4 py-2.5 ${h.layout === "center" ? "justify-center" : ""}`}
              style={{ backgroundColor: bg, color: fg, minHeight: h.heightDesktop || undefined }}
            >
              <div style={{ zoom: (h.logoDesktop || 100) / 100 } as CSSProperties}>
                <BrandLogo brand={brand} />
              </div>
              {h.search && h.layout === "left" ? (
                <span className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-xs text-muted-foreground">
                  Search
                </span>
              ) : null}
              <span className="text-sm">Cart</span>
            </div>
            {h.nav ? (
              <div
                className="flex gap-4 overflow-hidden px-4 py-2 text-sm whitespace-nowrap"
                style={{
                  backgroundColor: navBg,
                  color: navFg,
                  justifyContent: { left: "start", center: "safe center", right: "safe end" }[h.navAlign],
                }}
              >
                {h.categories ? <span>Categories</span> : null}
                {h.links.map((l, i) => (
                  <span key={i}>{l.label}</span>
                ))}
              </div>
            ) : null}
          </>
        )}
      </Preview>
      {unreadable ? (
        <p className="text-sm text-destructive sm:col-span-2">
          A text colour is too close to its background. Pick colours with more contrast.
        </p>
      ) : null}
      <StartOver onClick={() => setH({ ...defaultUiSettings.header, links: navLinks })} />
    </>
  );
}

export function FooterForm(p: Props) {
  return (
    <SettingsForm action={saveFooterSettings} versions={p.versions} label="Save footer" readOnly={p.readOnly}>
      <FooterFields {...p} />
    </SettingsForm>
  );
}

function FooterFields({ ui, brand }: Props) {
  const [f, setF] = useState(ui.footer);
  const [about, setAbout] = useState(brand.about);
  const set = (part: Partial<UiSettings["footer"]>) => setF((now) => ({ ...now, ...part }));
  const c = brand.colors;
  const [bg, fg] = [f.bg ?? c.primary, f.color ?? c.primaryForeground];
  const text = (k: "quickHeading" | "helpHeading" | "categoriesHeading" | "contactHeading", label: string) => (
    <F label={label} name={k} value={f[k]} maxLength={40} onChange={(e) => set({ [k]: e.target.value })} />
  );
  const columns = [
    { heading: f.quickHeading, lines: f.quickLinks.map((l) => l.label) },
    { heading: f.helpHeading, lines: f.helpLinks.map((l) => l.label) },
    { heading: f.categoriesHeading, lines: f.categories ? ["Your categories"] : [] },
    {
      heading: f.contactHeading,
      lines: f.contact ? [brand.contact.phone, brand.contact.email, brand.contact.address].filter(Boolean) : [],
    },
  ].filter((x) => x.lines.length);
  return (
    <>
      <Switch
        name="shown"
        checked={!f.hidden}
        onChange={(e) => set({ hidden: !e.target.checked })}
        label="Show the footer"
      />
      <Switch
        name="categories"
        checked={f.categories}
        onChange={(e) => set({ categories: e.target.checked })}
        label="Show the categories"
      />
      <Switch
        name="contact"
        checked={f.contact}
        onChange={(e) => set({ contact: e.target.checked })}
        label="Show the contact details"
        hint="Phone, email and address come from General. An empty one is not shown."
      />
      <Switch
        name="social"
        checked={f.social}
        onChange={(e) => set({ social: e.target.checked })}
        label="Show the social media links"
        hint="The links come from General. An empty one is not shown."
      />
      <Group title="Footer colours">
        <OwnColour name="bg" label="Background" value={f.bg} standard={c.primary} onChange={(v) => set({ bg: v })} />
        <OwnColour
          name="color"
          label="Text"
          value={f.color}
          standard={c.primaryForeground}
          onChange={(v) => set({ color: v })}
        />
      </Group>
      <Group title="Texts" hint="A blank text shows nothing. A column without links disappears with its heading.">
        <Area
          label="Text under the logo"
          name="about"
          value={about}
          maxLength={300}
          onChange={(e) => setAbout(e.target.value)}
        />
        {text("quickHeading", "First heading")}
        {text("helpHeading", "Second heading")}
        {text("categoriesHeading", "Categories heading")}
        {text("contactHeading", "Contact heading")}
        <F
          label="Copyright line"
          name="copyright"
          value={f.copyright}
          maxLength={160}
          placeholder="© {year} Your Store"
          hint="{year} becomes the current year."
          onChange={(e) => set({ copyright: e.target.value })}
        />
        <F
          label="Price note"
          name="priceNote"
          value={f.priceNote}
          maxLength={120}
          onChange={(e) => set({ priceNote: e.target.value })}
        />
        <F
          label="Categories to leave out of the footer"
          name="footerHiddenCategories"
          defaultValue={brand.footerHiddenCategories.join(", ")}
          placeholder="health-personal-care"
          hint="The part of the web address after /c/, separated by commas."
          wide
        />
        <F
          label="Categories to hide from the home page and the admin category list"
          name="hiddenCategories"
          defaultValue={brand.hiddenCategories.join(", ")}
          placeholder="old-stock"
          hint="Nothing is deleted. The category, its products and its page stay as they are."
          wide
        />
      </Group>
      <Links
        name="quickLinks"
        label="Links under the first heading"
        value={f.quickLinks}
        onChange={(quickLinks) => set({ quickLinks })}
      />
      <Links
        name="helpLinks"
        label="Links under the second heading"
        value={f.helpLinks}
        onChange={(helpLinks) => set({ helpLinks })}
      />
      <Preview>
        {f.hidden ? (
          <p className="p-4 text-sm text-muted-foreground">The footer is hidden.</p>
        ) : (
          <div className="space-y-4 p-4 text-sm" style={{ backgroundColor: bg, color: fg }}>
            {about.trim() ? <p className="max-w-sm whitespace-pre-line">{about}</p> : null}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {columns.map((x, i) => (
                <div key={i} className="min-w-0 space-y-1 break-words">
                  {x.heading ? <p className="font-semibold">{x.heading}</p> : null}
                  {x.lines.map((l, at) => (
                    <p key={at}>{l}</p>
                  ))}
                </div>
              ))}
            </div>
            {f.copyright ? <p>{f.copyright.replaceAll("{year}", String(new Date().getFullYear()))}</p> : null}
            {f.priceNote ? <p>{f.priceNote}</p> : null}
          </div>
        )}
      </Preview>
      {(f.bg || f.color) && contrastRatio(bg, fg) < FOOTER_CONTRAST ? (
        <p className="text-sm text-destructive sm:col-span-2">
          The text colour is too close to the background. Pick colours with more contrast.
        </p>
      ) : null}
      <StartOver
        onClick={() => {
          setF(defaultUiSettings.footer);
          setAbout(defaultBrand.about);
        }}
      />
    </>
  );
}
