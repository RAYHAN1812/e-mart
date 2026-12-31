"use client";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { takaOf, track, type TrackedItem } from "@/lib/tracking/data-layer";
import { deliveryFeesAction, placeOrderAction } from "@/app/(store)/checkout/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isBdPhone, quoteErrorText } from "@/lib/checkout/messages";
import type { CheckoutField, LandingCheckout } from "@/lib/landing/config";
import { LANDING_TEXTS, ownMessage, rawText, textOf, type LandingTexts } from "@/lib/landing/texts";
import { slotClass } from "@/lib/content/slots";
import { formatBDT } from "@/lib/money";
import { readAttribution, resetSessionId, sessionId } from "@/lib/stores/attribution";
import {
  forgetCheckouts,
  rememberCheckout,
  rememberedCheckout,
  type CheckoutDraft,
} from "@/lib/stores/checkout-memory";
import { cn } from "@/lib/utils";
import type { DeliveryFees, LandingDeliveryTexts, Quote, TermsText } from "@/lib/checkout/types";
import { AddressFields, simpleValues, type AddressValue } from "./address-fields";
import { OrderSuccess, type Placed } from "./order-success";
import { OrderSummary } from "./order-summary";
import { useQuote } from "./use-quote";
import { useUiText } from "@/components/ui-settings-provider";

type Item = { variant_id: string; quantity: number; landing?: string; pack?: string };

const methodLabel: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  sslcommerz: "কার্ড / ব্যাংক (SSLCommerz)",
};

/** The heading over an order form that sits inside another page. */
export const CHECKOUT_HEADING = "mb-4 text-center font-sans text-2xl font-bold";

const STANDARD_ORDER: CheckoutField[] = ["name", "phone", "address", "area", "note"];

/** What a shopper sees when the order was received but is waiting for our team. Never any detail about why. */
export function ReceivedNotice({ message, texts }: { message: string; texts?: LandingTexts }) {
  const box = useRef<HTMLDivElement>(null);
  const heading = textOf(texts, "received_heading");
  useEffect(() => {
    // The form was taller than this message, so without this a phone shows only what stands below it.
    box.current?.scrollIntoView({ block: "center" });
    box.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      ref={box}
      tabIndex={-1}
      role="status"
      className="rounded-lg border bg-card p-6 text-center font-sans outline-none"
    >
      {heading ? (
        <p data-lp="received_heading" className="text-lg font-bold">
          {heading}
        </p>
      ) : null}
      <p data-lp="received_message" className="mt-2 whitespace-pre-line text-muted-foreground">
        {textOf(texts, "received_message", { shop: message })}
      </p>
    </div>
  );
}

const POLICIES = {
  terms: ["co_terms_link", "/terms"],
  returns: ["co_returns_link", "/return-refund-policy"],
  privacy: ["co_privacy_link", "/privacy-policy"],
} as const;

/** The terms line, with links in the place of {terms}, {returns} and {privacy}. */
function TermsLine({ texts, shop }: { texts?: LandingTexts; shop?: TermsText }) {
  const line = shop ? shop.text : rawText(texts, "co_terms");
  if (!line) return null;
  return (
    <p
      data-co="terms"
      data-lp="co_terms"
      className={cn(
        "text-center text-xs leading-relaxed whitespace-pre-line text-muted-foreground",
        shop && slotClass("checkout.terms"),
      )}
    >
      {shop?.css ? <style>{shop.css}</style> : null}
      {line.split(/(\{(?:terms|returns|privacy)\})/).map((part, i) => {
        const policy = i % 2 ? POLICIES[part.slice(1, -1) as keyof typeof POLICIES] : null;
        if (!policy) return part;
        const label = textOf(texts, policy[0]);
        // These open beside the form, so nothing typed is lost.
        return label ? (
          <a
            key={i}
            href={policy[1]}
            target="_blank"
            data-lp={policy[0]}
            className="underline underline-offset-2 hover:text-foreground"
          >
            {label}
          </a>
        ) : null;
      })}
    </p>
  );
}

export function CheckoutForm({
  items,
  methods,
  source = "checkout",
  fees,
  onPlaced,
  onReceived,
  onQuantity,
  onRemove,
  prefill,
  terms,
  summaryPosition = "side",
  idPrefix = "co",
  landing,
  started = true,
  design,
  preview,
  texts,
  shownName,
}: {
  items: Item[];
  methods: Record<string, boolean>;
  source?: string;
  fees?: DeliveryFees;
  onPlaced?: (placed: Placed) => void;
  /** Called instead of showing the notice here, when the page that owns the cart wants to show it itself. */
  onReceived?: (message: string) => void;
  onQuantity?: (variantId: string, quantity: number) => void;
  onRemove?: (variantId: string) => void;
  /** Saved details of a signed-in customer; the shopper can still change every field. */
  prefill?: { name: string; phone: string; email: string; address: AddressValue };
  /** The shop's own line under the order button (Settings, Website text). Landing pages have theirs in `texts`. */
  terms?: TermsText;
  summaryPosition?: "side" | "inline";
  /** Keeps the fields of two forms on one page apart. */
  idPrefix?: string;
  /** The form of a landing page: with a delivery note, and the page's own words about delivery. */
  landing?: LandingDeliveryTexts;
  /** false while the form only stands on the page and the shopper has not turned to it: no checkout is counted yet. */
  started?: boolean;
  /** Wording, order and optional fields of a landing page's form. Its colours and sizes are CSS (section-style.ts). */
  design?: LandingCheckout;
  /** A landing page's own wording of labels and messages, and its own name for the product. */
  texts?: LandingTexts;
  shownName?: string;
  /**
   * For staff: the form looks and answers like the real one, with this total, but it saves, counts and orders nothing.
   */
  preview?: (district: string) => Quote;
}) {
  const router = useRouter();
  const uiText = useUiText();
  const [contact, setContact] = useState({
    name: prefill?.name ?? "",
    phone: prefill?.phone ?? "",
    email: "",
    note: "",
  });
  const [address, setAddress] = useState<AddressValue>(() => {
    const saved = prefill?.address;
    const offered = { Dhaka: fees?.inside !== null, "Outside Dhaka": fees?.outside !== null };
    if (saved && offered[saved.district as keyof typeof offered]) return saved;
    return {
      ...(offered["Outside Dhaka"] ? simpleValues.outside : simpleValues.inside),
      address: saved?.address ?? "",
    };
  });
  // Keep the fixed order of methodLabel, whatever order the server lists the methods in.
  const enabled = Object.keys(methodLabel).filter((k) => methods[k]);
  const [payment] = useState(enabled[0] ?? "cod");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  /** The order button was pressed before the total was known. */
  const [early, setEarly] = useState(false);
  /** Set when the order was received but is waiting for a check by our team. Shown as plain text, no details. */
  const [received, setReceived] = useState("");
  /** The saved order, when the customer stays on this page. */
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [placing, startPlacing] = useTransition();
  const itemsKey = JSON.stringify(items);
  const latest = useQuote(preview ? "[]" : itemsKey, address.district, address.area);
  const { setQuote, quoting } = latest;
  // An amount worked out for another district must not stand on the order button.
  const quote = preview ? preview(address.district) : latest.failed ? null : latest.quote;
  const inert = !!preview;
  const inSync =
    !!quote && quote.lines.every((l) => items.find((i) => i.variant_id === l.variant_id)?.quantity === l.quantity);
  const calculating = !latest.failed && !quote?.errors.length && (!quote?.zone || quoting || !inSync);
  /** Why the order can't be placed right now, or null when the total stands. */
  const notYet = quote?.errors[0]
    ? ownMessage(texts, quoteErrorText[quote.errors[0].code] ?? LANDING_TEXTS.err_other)
    : latest.failed
      ? textOf(texts, "err_offline")
      : calculating
        ? textOf(texts, "msg_calculating")
        : null;
  const draftKey = useRef<string | null>(null);
  /** An invisible field people never fill; simple bots do. */
  const trap = useRef<HTMLInputElement>(null);

  const feesRef = useRef(fees);

  // Prices on the inside/outside Dhaka choice, worked out for this order's products.
  const [liveFees, setLiveFees] = useState<DeliveryFees | undefined>(undefined);
  useEffect(() => {
    const parsed = JSON.parse(itemsKey) as Item[];
    if (!parsed.length || !fees || inert) return;
    let alive = true;
    // Only the amounts beside the two choices; without an answer the shop's usual charges stay there.
    deliveryFeesAction(parsed)
      .then((f) => {
        if (alive && f) setLiveFees(f);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [itemsKey, fees, inert]);

  // Tracking: one event each, no personal details. The quote comes from the database, so prices are real.
  const tracked: TrackedItem[] = useMemo(
    () =>
      (quote?.lines ?? []).map((l) => ({
        item_id: l.tracking_id ?? l.product_id,
        item_name: l.name,
        item_brand: l.brand,
        item_category: l.category,
        item_variant: l.variant_title || undefined,
        price: takaOf(l.unit_price),
        quantity: l.quantity,
      })),
    [quote],
  );
  const trackedRef = useRef(tracked);
  useEffect(() => {
    trackedRef.current = tracked;
  }, [tracked]);
  useEffect(() => {
    if (started && !inert && tracked.length && !quote?.errors.length)
      track("begin_checkout", tracked, { key: `begin_checkout:${source}`, coupon: quote?.coupon?.code });
  }, [tracked, quote, source, started, inert]);
  useEffect(() => {
    if (started && !inert && tracked.length && quote?.zone && address.district)
      track("add_shipping_info", tracked, {
        key: `add_shipping_info:${source}`,
        coupon: quote.coupon?.code,
        shipping_tier: quote.zone.name,
      });
  }, [tracked, quote, address.district, source, started, inert]);
  const removeLine = onRemove
    ? (variantId: string) => {
        const gone = quote?.lines.find((l) => l.variant_id === variantId);
        if (gone)
          track(
            "remove_from_cart",
            [
              {
                item_id: gone.tracking_id ?? gone.product_id,
                item_name: gone.name,
                item_brand: gone.brand,
                item_category: gone.category,
                price: takaOf(gone.unit_price),
                quantity: gone.quantity,
              },
            ],
            { key: `remove_from_cart:${variantId}:${Date.now()}` },
          );
        onRemove(variantId);
      }
    : undefined;

  // Save what the shopper typed so staff can follow up if they leave (see the privacy note).
  const draftJson = useMemo(
    () => JSON.stringify({ ...contact, ...address, items: JSON.parse(itemsKey) as Item[] } satisfies CheckoutDraft),
    [contact, address, itemsKey],
  );
  /** The details the shop doesn't have yet, and the last ones it was sent. */
  const unsent = useRef<string | null>(null);
  const sent = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoring = useRef(false);
  /** The order was placed or received: what is still in the form is no longer an unfinished one. */
  const closed = useRef(false);
  const saveNow = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const json = unsent.current;
    const key = draftKey.current;
    if (!json || !key) return;
    unsent.current = null;
    sent.current = json;
    const details = JSON.parse(json) as CheckoutDraft;
    // `keepalive` lets the request finish after the page is gone.
    fetch("/api/checkout-draft", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...details, draftKey: key, at: Date.now(), source, attribution: readAttribution() }),
    })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        // Not when something newer was typed meanwhile, or the order was placed.
        if (!unsent.current && rememberedCheckout(source)?.key === key)
          rememberCheckout(source, { key, draft: details, sent: true });
        if (details.phone.replace(/\D/g, "").length >= 11 && trackedRef.current.length)
          track("checkout_incomplete", trackedRef.current, { key: `checkout_incomplete:${source}`, step: "details" });
      })
      .catch(() => {
        // Sent again with the next change, when the connection returns, or when the page is left.
        if (sent.current !== json) return;
        sent.current = null;
        unsent.current ??= json;
      });
  }, [source]);

  // A refresh or a closed tab must not cost the shopper what they typed.
  useEffect(() => {
    // Without a key nothing typed is remembered or sent.
    if (inert) return;
    const kept = rememberedCheckout(source);
    draftKey.current = kept?.key ?? crypto.randomUUID();
    closed.current = false;
    if (!kept) return;
    const d = kept.draft;
    restoring.current = true;
    (kept.sent ? sent : unsent).current = JSON.stringify(d);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage can't be read while rendering on the server
    setContact({ name: d.name, phone: d.phone, email: d.email, note: d.note });
    setAddress((now) => {
      const offered = d.district === "Dhaka" ? feesRef.current?.inside !== null : feesRef.current?.outside !== null;
      return offered
        ? { division: d.division, district: d.district, area: d.area, address: d.address }
        : { ...now, address: d.address };
    });
  }, [source, inert]);

  useEffect(() => {
    // The first look is at the form before the remembered details are in it.
    if (restoring.current) {
      restoring.current = false;
      return;
    }
    if (closed.current || !draftKey.current || draftJson === sent.current) return;
    const d = JSON.parse(draftJson) as CheckoutDraft;
    if (![d.name, d.phone, d.email, d.address, d.note].some((x) => x.trim())) return;
    unsent.current = draftJson;
    rememberCheckout(source, { key: draftKey.current, draft: d, sent: false });
    saveTimer.current = setTimeout(saveNow, 1200);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [draftJson, source, saveNow]);

  // Leaving is often the last thing we hear of a shopper: send what is still waiting.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") saveNow();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", saveNow);
    window.addEventListener("online", saveNow);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", saveNow);
      window.removeEventListener("online", saveNow);
      saveNow();
    };
  }, [saveNow]);

  /** The order reached the shop: nothing is incomplete any more, and the next order starts empty. */
  const closeDraft = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    unsent.current = null;
    closed.current = true;
    forgetCheckouts();
    resetSessionId(`sm.checkout.${source}`);
  };

  const validate = useCallback(() => {
    const e: Record<string, string> = {};
    if (contact.name.trim().length < 2) e.name = textOf(texts, "err_name");
    if (!isBdPhone(contact.phone)) e.phone = textOf(texts, "err_phone");
    if (contact.email && !/^\S+@\S+\.\S+$/.test(contact.email)) e.email = textOf(texts, "err_email");
    if (address.address.trim().length < 5) e.address = textOf(texts, "err_address");
    if (!address.district) e.district = textOf(texts, "err_area");
    return e;
  }, [contact, address, texts]);

  const order = design?.order ?? STANDARD_ORDER;
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (inert) {
      // The editor around the preview is a form too.
      ev.stopPropagation();
      setFormError("Preview only: no order was placed.");
      return;
    }
    setFormError("");
    const e = validate();
    setErrors(e);
    // The first one down the page.
    const first = order.map((f) => (f === "area" ? "district" : f)).find((f) => e[f]);
    if (first) {
      document.getElementById(`${idPrefix}-${first}`)?.focus();
      return;
    }
    setEarly(!!notYet);
    if (notYet || !quote) return;
    startPlacing(async () => {
      // A lost connection must not throw the typed details away. The same checkout key is sent again on a retry, so an
      // order that did reach the server is returned, never placed twice.
      const res = await placeOrderAction({
        // Read now, not when the form opened: another form on this page may have used up the first key.
        checkoutKey: sessionId(`sm.checkout.${source}`),
        draftKey: draftKey.current ?? undefined,
        name: contact.name,
        phone: contact.phone,
        email: contact.email || undefined,
        note: contact.note || undefined,
        division: address.division,
        district: address.district,
        area: address.area,
        address: address.address,
        payment: payment as "cod",
        items: JSON.parse(itemsKey) as Item[],
        expectedTotal: quote.total,
        source,
        attribution: readAttribution(),
        trap: trap.current?.value || undefined,
      }).catch(() => null);
      if (!res) {
        setFormError(textOf(texts, "err_offline"));
        return;
      }
      if (res.ok) {
        closeDraft();
        setPlaced(res);
        onPlaced?.(res);
        // On to the order's own page, which reports the sale. Until it opens, the confirmation already stands here. That
        // page knows its visitor by a cookie, so a browser that refuses cookies stays here.
        if (navigator.cookieEnabled !== false) router.replace(`/order-success/${encodeURIComponent(res.number)}`);
        return;
      }
      if (res.pending) {
        closeDraft();
        if (onReceived) onReceived(res.error);
        else setReceived(res.error);
        return;
      }
      if (res.quote) setQuote(res.quote);
      if (res.field) setErrors((x) => ({ ...x, [res.field!]: ownMessage(texts, res.error) }));
      setFormError(ownMessage(texts, res.error));
    });
  };

  const fieldErr = (k: string) =>
    errors[k] ? (
      <p id={`${idPrefix}-${k}-err`} className="mt-1 text-sm text-destructive">
        {errors[k]}
      </p>
    ) : null;

  const summaryTitle = design?.summary_title ?? (landing ? "অর্ডার সারাংশ" : "অর্ডারের সারসংক্ষেপ");
  const summary = (
    <div data-co="box" className="rounded-lg border bg-card p-4">
      {summaryTitle ? (
        <h2 data-lp="co_summary_title" className="mb-4 font-sans text-xl font-bold">
          {summaryTitle}
        </h2>
      ) : null}
      <OrderSummary
        quote={quote}
        items={items}
        pending={quoting}
        failed={latest.failed}
        onQuantity={onQuantity}
        onRemove={removeLine}
        deliveryTime={uiText.deliveryTime}
        freeText={landing?.freeText}
        texts={texts}
        shownName={shownName}
      />
    </div>
  );

  /** A label left blank is not shown, but a screen reader still says what the box is for. */
  const label = (field: string, own: string | undefined, standard: string, required = false) => (
    <Label
      data-lp={`co_label co_label_${field}`}
      htmlFor={`${idPrefix}-${field}`}
      className={cn("text-base font-semibold", own === "" && "sr-only")}
    >
      {own || standard}
      {required ? <span className="text-destructive">*</span> : null}
    </Label>
  );
  const input = (
    key: "name" | "phone" | "email",
    extra: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "id">,
  ) => (
    <Input
      id={`${idPrefix}-${key}`}
      value={contact[key]}
      aria-invalid={!!errors[key]}
      aria-describedby={errors[key] ? `${idPrefix}-${key}-err` : undefined}
      onChange={(e) => setContact({ ...contact, [key]: e.target.value })}
      {...extra}
      className={cn("h-12 text-base", extra.className)}
    />
  );
  const addressHalf = (only: "address" | "area") => (
    <AddressFields
      value={address}
      onChange={setAddress}
      errors={errors}
      simple
      only={only}
      idPrefix={idPrefix}
      fees={fees ? (liveFees ?? fees) : undefined}
      landing={landing}
      texts={design}
      own={texts}
    />
  );
  const fields: Partial<Record<CheckoutField, ReactNode>> = {
    name: (
      <div>
        {label("name", design?.name_label, "আপনার নাম", true)}
        {input("name", {
          autoComplete: "name",
          placeholder: design?.name_placeholder ?? "আপনার সম্পূর্ণ নাম লিখুন",
          maxLength: 120,
          required: true,
        })}
        {fieldErr("name")}
      </div>
    ),
    phone: (
      <div>
        {label("phone", design?.phone_label, "আপনার মোবাইল নম্বর", true)}
        <div className="flex">
          <span
            data-co="prefix"
            className="grid h-12 place-items-center rounded-l-md border border-r-0 bg-secondary px-4 font-medium"
          >
            +88
          </span>
          {input("phone", {
            type: "tel",
            inputMode: "numeric",
            autoComplete: "tel",
            className: "rounded-l-none",
            placeholder: design?.phone_placeholder ?? "১১ ডিজিটের মোবাইল নম্বর লিখুন",
            maxLength: 14,
            required: true,
          })}
        </div>
        {fieldErr("phone")}
      </div>
    ),
    email: design?.show_email ? (
      <div>
        {label("email", design.email_label, "ইমেইল (ঐচ্ছিক)")}
        {input("email", {
          type: "email",
          autoComplete: "email",
          placeholder: design.email_placeholder,
          maxLength: 200,
        })}
        {fieldErr("email")}
      </div>
    ) : null,
    address: addressHalf("address"),
    area: addressHalf("area"),
    note:
      landing && design?.show_note !== false ? (
        <div>
          {label("note", design?.note_label, "ডেলিভারি নোট (ঐচ্ছিক)")}
          <textarea
            id={`${idPrefix}-note`}
            className="flex min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:text-sm"
            placeholder={design?.note_placeholder ?? "ডেলিভারি নিয়ে কোনো নির্দেশনা থাকলে লিখুন"}
            value={contact.note}
            maxLength={500}
            onChange={(e) => setContact({ ...contact, note: e.target.value })}
          />
        </div>
      ) : null,
  };

  if (placed) return <OrderSuccess placed={placed} texts={texts} shownName={shownName} />;
  if (received) return <ReceivedNotice message={received} texts={texts} />;

  /** The summary stands beside the fields on larger screens, and between the fields and the button on phones. */
  const beside = summaryPosition === "inline" && design?.desktop_layout === "side";

  /** What comes last: help, a problem, the order button and the terms. */
  const finish = (
    <>
      {design?.instructions ? (
        <p data-co="text" data-lp="co_text" className="text-sm leading-relaxed whitespace-pre-line">
          {design.instructions}
        </p>
      ) : null}
      {early || formError ? (
        <p
          role="alert"
          className={cn(
            "rounded-md border p-3 text-sm",
            early && (calculating || !notYet)
              ? "border-primary/40 bg-primary/5 font-medium"
              : "border-destructive/40 bg-destructive/5 text-destructive",
          )}
        >
          {/* Never placed by itself once the total is there: the shopper sees the amount first. */}
          {early ? (notYet ?? textOf(texts, "msg_confirm", { total: formatBDT(quote?.total ?? 0) })) : formError}
        </p>
      ) : null}

      <Button
        type="submit"
        data-lp="co_button"
        variant="accent"
        size="lg"
        className="h-12 w-full text-base font-bold whitespace-normal"
        disabled={placing || !items.length}
      >
        {placing ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {placing
          ? textOf(texts, "msg_placing")
          : `${design?.button_text || "অর্ডার নিশ্চিত করুন"}${quote?.zone && design?.button_total !== false ? ` (${formatBDT(quote.total)})` : ""}`}
      </Button>
      <TermsLine texts={texts} shop={terms} />
    </>
  );

  return (
    <form
      lang="bn"
      onSubmit={submit}
      noValidate
      className={
        summaryPosition === "side"
          ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
          : beside
            ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start"
            : "space-y-6"
      }
    >
      <div className="space-y-6">
        <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
          <label lang="en">
            Leave this empty
            <input ref={trap} type="text" name="sm_extra" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <section data-co="fields" className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
          {order.map((f) => (fields[f] ? <Fragment key={f}>{fields[f]}</Fragment> : null))}
        </section>

        {summaryPosition === "inline" && !beside ? summary : null}
        {beside ? null : finish}
      </div>
      {beside ? (
        <>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">{summary}</div>
          <div className="space-y-6 lg:col-start-1">{finish}</div>
        </>
      ) : null}
      {summaryPosition === "side" ? <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside> : null}
    </form>
  );
}
