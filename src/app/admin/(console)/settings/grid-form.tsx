"use client";
import { createContext, useActionState, useContext, useState } from "react";
import type { Brand } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { useUiText } from "@/components/ui-settings-provider";
import { ProductCard, type ProductCardData } from "@/components/store/product-card";
import { defaultButton, defaultGridLook, type GridLook } from "@/lib/ui-settings/defaults";
import { gridListProps, type GridMode } from "@/lib/ui-settings/grid-style";
import { keepValues } from "@/lib/keep-values";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { tryAction } from "@/lib/try-action";
import { whenLive } from "@/lib/when-live";
import type { SettingsState } from "./actions";
import { resetGridSettings, saveGridSettings } from "./ui-actions";

const input = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const sample = (n: number, name: string, price: number, compareAt: number | null, img: string): ProductCardData => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  slug: `sample-${n}`,
  name,
  imageUrl: img,
  imageAlt: name,
  price,
  compareAt,
  stock: 10,
});
const SAMPLES = [
  sample(1, "স্টেইনলেস স্টিল ইলেকট্রিক কেটলি ১.৫ লিটার", 165000, 199000, "/samples/kettle.jpg"),
  sample(2, "Wireless Bluetooth Headphones", 249000, null, "/samples/headphones.jpg"),
  sample(3, "Glass Water Bottle with Sleeve", 89000, 110000, "/samples/bottle.jpg"),
  sample(4, "Portable Blender 500ml", 129000, null, "/samples/blender.jpg"),
  sample(5, "Compact Travel Backpack", 189000, 220000, "/samples/backpack.jpg"),
  sample(6, "LED Desk Lamp", 99000, null, "/samples/lamp.jpg"),
];
const WEIGHTS = [400, 500, 600, 700, 800] as const;

/** The saved look with every box filled in: a look from before phone price sizes existed shows the size phones use now. */
function editable(saved: GridLook | null): GridLook {
  if (!saved) return defaultGridLook;
  const fill = (p: GridLook["price"]["sale"]) => ({ ...p, sizeMobile: p.sizeMobile ?? Math.min(32, p.size) });
  const { regular, sale, original, align } = saved.price;
  const { image, discount, pages } = defaultGridLook;
  return {
    ...saved,
    price: { regular: fill(regular), sale: fill(sale), original: fill(original), align: align ?? "left" },
    image: saved.image ?? image,
    discount: saved.discount ?? discount,
    pages: saved.pages ?? pages,
  };
}

type Path = string[];
function setIn<T>(obj: T, path: Path, value: unknown): T {
  const [k, ...rest] = path;
  const o = obj as Record<string, unknown>;
  return { ...o, [k]: rest.length ? setIn(o[k], rest, value) : value } as T;
}

type Ctx = {
  look: GridLook;
  set: (p: Path, v: unknown) => void;
  readOnly: boolean;
  /** The colours the card has while a box is on Default. */
  builtIn: Record<string, string>;
};
const GridCtx = createContext<Ctx>({ look: defaultGridLook, set: () => {}, readOnly: true, builtIn: {} });
const useGrid = () => useContext(GridCtx);
const getAt = (look: GridLook, p: Path) => p.reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], look);

function Num({ label, path, min, max }: { label: string; path: Path; min: number; max: number }) {
  const { look, set, readOnly } = useGrid();
  const saved = (getAt(look, path) as number | undefined) ?? min;
  // What is being typed. Limits apply when leaving the box: applied on every key they would turn "18" into "10", then "108".
  const [text, setText] = useState<string | null>(null);
  const valid = (t: string) => t.trim() !== "" && Number.isInteger(Number(t)) && Number(t) >= min && Number(t) <= max;
  return (
    <label className="grid gap-1 text-xs">
      <span>
        {label}{" "}
        <span className="text-muted-foreground">
          {min} to {max}
        </span>
      </span>
      <input
        type="number"
        className={input}
        min={min}
        max={max}
        disabled={readOnly}
        value={text ?? saved}
        onChange={(e) => {
          setText(e.target.value);
          if (valid(e.target.value)) set(path, Number(e.target.value));
        }}
        onBlur={() => {
          if (text !== null && text.trim() !== "" && !valid(text))
            set(path, Math.min(max, Math.max(min, Math.round(Number(text) || min))));
          setText(null);
        }}
      />
    </label>
  );
}

function Pick({
  label,
  path,
  options,
}: {
  label: string;
  path: Path;
  options: { v: string | number | boolean; t: string }[];
}) {
  const { look, set, readOnly } = useGrid();
  return (
    <label className="grid gap-1 text-xs">
      {label}
      <select
        className={input}
        disabled={readOnly}
        value={String(getAt(look, path))}
        onChange={(e) => set(path, options.find((o) => String(o.v) === e.target.value)!.v)}
      >
        {options.map((o) => (
          <option key={String(o.v)} value={String(o.v)}>
            {o.t}
          </option>
        ))}
      </select>
    </label>
  );
}

function Words({ label, path, max, placeholder }: { label: string; path: Path; max: number; placeholder: string }) {
  const { look, set, readOnly } = useGrid();
  return (
    <label className="col-span-2 grid gap-1 text-xs">
      {label}
      <input
        className={input}
        maxLength={max}
        disabled={readOnly}
        placeholder={placeholder}
        value={(getAt(look, path) as string | undefined) ?? ""}
        onChange={(e) => set(path, e.target.value || undefined)}
      />
    </label>
  );
}

function Weight({ label, path }: { label: string; path: Path }) {
  return <Pick label={label} path={path} options={WEIGHTS.map((w) => ({ v: w, t: String(w) }))} />;
}

function Color({ label, path }: { label: string; path: Path }) {
  const { look, set, readOnly, builtIn: all } = useGrid();
  const v = getAt(look, path) as string | null;
  // Switching "Default" off starts from the colour that shows now, not from black.
  const builtIn = all[path.join(".")] ?? all.text;
  return (
    <div className="grid gap-1 text-xs">
      {label}
      <div className="flex h-9 items-center gap-2">
        <input
          type="color"
          aria-label={label}
          disabled={readOnly}
          value={v ?? builtIn}
          onChange={(e) => set(path, e.target.value)}
          className="h-9 w-12 rounded border"
        />
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={v === null}
            onChange={(e) => set(path, e.target.checked ? null : builtIn)}
          />
          Default
        </label>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid grid-cols-2 gap-3 rounded-md border p-3 sm:grid-cols-4">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      {children}
    </fieldset>
  );
}

export function GridForm({
  saved,
  versions,
  readOnly,
  colors,
}: {
  colors: Brand["colors"];
  saved: GridLook | null;
  versions: string;
  readOnly: boolean;
}) {
  const [look, setLook] = useState<GridLook>(() => editable(saved));
  const [mode, setMode] = useState<GridMode>("desktop");
  // What is live now, to know whether anything here is still unsaved.
  const [live, setLive] = useState(() => JSON.stringify(editable(saved)));
  const [state, action, pending] = useActionState(async (prev: SettingsState, f: FormData) => {
    const resetting = f.get("intent") === "reset";
    const r: SettingsState = await whenLive(
      await tryAction(resetting ? resetGridSettings(prev, f) : saveGridSettings(prev, f)),
      "/products",
    );
    if (r.ok) {
      if (resetting) setLook(defaultGridLook);
      setLive(resetting ? JSON.stringify(defaultGridLook) : String(f.get("look")));
    }
    return r;
  }, {} as SettingsState);
  const dirty = JSON.stringify(look) !== live;
  useUnsavedWarning(dirty && !readOnly);
  const set = (p: Path, v: unknown) => setLook((l) => setIn(l, p, v));
  const order = defaultButton("order", colors);
  const builtIn = {
    text: colors.ink,
    "button.bg": order.bg,
    "button.fg": order.fg,
    "card.bg": "#FFFFFF",
    "card.border": "#E5E7EB",
    "discount.bg": colors.sale,
    "discount.fg": "#FFFFFF",
  };
  const { orderLabel } = useUiText();
  const width = mode === "mobile" ? 390 : mode === "tablet" ? 768 : 1100;
  const list = gridListProps(look, mode);

  return (
    <GridCtx value={{ look, set, readOnly, builtIn }}>
      <div className="space-y-4">
        <form onSubmit={keepValues(action)} className="space-y-3">
          <input type="hidden" name="versions" value={versions} />
          <input type="hidden" name="look" value={JSON.stringify(look)} />
          <Pick
            label="Where this look is used"
            path={["pages"]}
            options={[
              { v: "products", t: "Only the All Products page (/products)" },
              { v: "all", t: "All Products, home page, categories, search and offers" },
            ]}
          />
          <Group title="Grid layout">
            <Pick
              label="Desktop columns"
              path={["cols", "desktop"]}
              options={[2, 3, 4, 5, 6].map((n) => ({ v: n, t: String(n) }))}
            />
            <Pick
              label="Tablet columns"
              path={["cols", "tablet"]}
              options={[2, 3, 4].map((n) => ({ v: n, t: String(n) }))}
            />
            <Pick
              label="Mobile columns"
              path={["cols", "mobile"]}
              options={[1, 2].map((n) => ({ v: n, t: String(n) }))}
            />
            <span />
            <Num label="Horizontal gap, desktop and tablet (px)" path={["gap", "x"]} min={0} max={64} />
            <Num label="Vertical gap, desktop and tablet (px)" path={["gap", "y"]} min={0} max={64} />
            <Num label="Mobile gap (px)" path={["gap", "mobile"]} min={0} max={32} />
          </Group>
          <Group title="Product title">
            <Pick
              label="Font"
              path={["title", "family"]}
              options={[
                { v: "default", t: "Site font (Bangla + English)" },
                { v: "display", t: "Heading font" },
                { v: "serif", t: "Serif" },
              ]}
            />
            <Num label="Desktop size (px)" path={["title", "sizeDesktop"]} min={10} max={28} />
            <Num label="Mobile size (px)" path={["title", "sizeMobile"]} min={10} max={24} />
            <Weight label="Weight" path={["title", "weight"]} />
            <Color label="Text colour" path={["title", "color"]} />
            <Num label="Line height (%)" path={["title", "lineHeight"]} min={100} max={200} />
            <Pick
              label="Alignment"
              path={["title", "align"]}
              options={[
                { v: "left", t: "Left" },
                { v: "center", t: "Centre" },
                { v: "right", t: "Right" },
              ]}
            />
          </Group>
          <Group title="Product picture">
            <Pick
              label="Shape"
              path={["image", "ratio"]}
              options={[
                { v: "1/1", t: "Square 1:1" },
                { v: "4/5", t: "Tall 4:5" },
                { v: "3/4", t: "Tall 3:4" },
                { v: "4/3", t: "Wide 4:3" },
                { v: "16/9", t: "Wide 16:9" },
              ]}
            />
            <Pick
              label="Display"
              path={["image", "fit"]}
              options={[
                { v: "contain", t: "Whole picture" },
                { v: "cover", t: "Fill the box" },
              ]}
            />
            <Num label="Space around (px)" path={["image", "padding"]} min={0} max={24} />
            <Num label="Corners (px)" path={["image", "radius"]} min={0} max={32} />
          </Group>
          <Group title="Discount label">
            <Pick
              label="Show"
              path={["discount", "show"]}
              options={[
                { v: true, t: "Shown" },
                { v: false, t: "Hidden" },
              ]}
            />
            <Color label="Background" path={["discount", "bg"]} />
            <Color label="Text colour" path={["discount", "fg"]} />
            <Pick
              label="Price alignment, desktop and tablet"
              path={["price", "align"]}
              options={[
                { v: "left", t: "Left" },
                { v: "center", t: "Centre" },
                { v: "right", t: "Right" },
              ]}
            />
          </Group>
          <Group title="Regular price (no discount)">
            <Num label="Desktop and tablet size (px)" path={["price", "regular", "size"]} min={10} max={40} />
            <Num label="Mobile size (px)" path={["price", "regular", "sizeMobile"]} min={10} max={32} />
            <Weight label="Weight" path={["price", "regular", "weight"]} />
            <Color label="Colour" path={["price", "regular", "color"]} />
          </Group>
          <Group title="Sale price (discounted products)">
            <Num label="Desktop and tablet size (px)" path={["price", "sale", "size"]} min={10} max={40} />
            <Num label="Mobile size (px)" path={["price", "sale", "sizeMobile"]} min={10} max={32} />
            <Weight label="Weight" path={["price", "sale", "weight"]} />
            <Color label="Colour" path={["price", "sale", "color"]} />
          </Group>
          <Group title="Original (previous) price, shown struck through">
            <Num label="Desktop and tablet size (px)" path={["price", "original", "size"]} min={10} max={40} />
            <Num label="Mobile size (px)" path={["price", "original", "sizeMobile"]} min={10} max={32} />
            <Weight label="Weight" path={["price", "original", "weight"]} />
            <Color label="Colour" path={["price", "original", "color"]} />
          </Group>
          <Group title="Order button (অর্ডার করুন)">
            <Words
              label="Button text (empty: the shop’s order button text)"
              path={["button", "label"]}
              max={40}
              placeholder={orderLabel}
            />
            <Color label="Background" path={["button", "bg"]} />
            <Color label="Text colour" path={["button", "fg"]} />
            <Num label="Corner radius (px)" path={["button", "radius"]} min={0} max={40} />
            <Weight label="Font weight" path={["button", "weight"]} />
            <Num label="Desktop font size (px)" path={["button", "sizeDesktop"]} min={11} max={22} />
            <Num label="Mobile font size (px)" path={["button", "sizeMobile"]} min={11} max={20} />
            <Num label="Desktop height (px)" path={["button", "heightDesktop"]} min={32} max={64} />
            <Num label="Mobile height (px)" path={["button", "heightMobile"]} min={32} max={64} />
            <Num label="Horizontal padding (px)" path={["button", "padX"]} min={4} max={40} />
            <Num label="Vertical padding (px)" path={["button", "padY"]} min={0} max={20} />
          </Group>
          <Group title="Card">
            <Color label="Background" path={["card", "bg"]} />
            <Color label="Border colour" path={["card", "border"]} />
            <Num label="Border width (px)" path={["card", "borderWidth"]} min={0} max={6} />
            <Num label="Corner radius (px)" path={["card", "radius"]} min={0} max={32} />
            <Pick
              label="Hover shadow"
              path={["card", "shadow"]}
              options={[
                { v: "none", t: "None" },
                { v: "soft", t: "Soft" },
                { v: "medium", t: "Medium" },
                { v: "strong", t: "Strong" },
              ]}
            />
            <Num label="Hover transition (ms)" path={["card", "transition"]} min={0} max={600} />
            <Num label="Padding (px)" path={["card", "padding"]} min={0} max={32} />
          </Group>
          {!readOnly ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending || !dirty}
                onClick={() => setLook(JSON.parse(live) as GridLook)}
              >
                Undo changes
              </Button>
              <Button type="submit" name="intent" value="reset" variant="outline" formNoValidate disabled={pending}>
                Use the default look
              </Button>
              {state.error ? (
                <span role="alert" className="text-sm text-destructive">
                  {state.error}
                </span>
              ) : dirty ? (
                <span role="status" className="text-sm text-muted-foreground">
                  You have unsaved changes.
                </span>
              ) : state.ok ? (
                <span role="status" className="text-sm text-success">
                  {state.ok}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">You can view these settings but not change them.</p>
          )}
          <p className="text-xs text-muted-foreground">
            {saved
              ? saved.pages === "all"
                ? "A custom look is saved and live on every product list of the shop. "
                : "A custom look is saved and live on the All Products page only. The home page and categories keep the built-in card. "
              : "No custom look is saved yet: the store uses its built-in card. Nothing changes until you press Save. "}
            <a href="/products" target="_blank" className="font-medium text-primary underline underline-offset-4">
              Open All Products
            </a>
          </p>
        </form>

        <div className="rounded-md border p-3">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Live preview (not saved until you press Save)</p>
            <div className="ml-auto flex gap-1">
              {(["desktop", "tablet", "mobile"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`rounded-md border px-3 py-1 text-xs capitalize ${mode === m ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto rounded bg-background p-3">
            <ul {...list} style={{ ...list.style, width, maxWidth: "none" }} className={`${list.className} mx-auto`}>
              {SAMPLES.map((p) => (
                <li key={p.id}>
                  <ProductCard product={p} look={look} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </GridCtx>
  );
}
