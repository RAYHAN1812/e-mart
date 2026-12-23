"use client";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { takaOf, track, type TrackedItem } from "@/lib/tracking/data-layer";
import { deliveryFeesAction, placeOrderAction, saveDraftAction } from "@/app/(store)/checkout/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isBdPhone, quoteErrorText } from "@/lib/checkout/messages";
import { formatBDT } from "@/lib/money";
import { readAttribution, resetSessionId, sessionId } from "@/lib/stores/attribution";
import { cn } from "@/lib/utils";
import { AddressFields, simpleValues, type DeliveryFees, type AddressValue } from "./address-fields";
import { OrderSummary } from "./order-summary";
import { useQuote } from "./use-quote";
import { useUiText } from "@/components/ui-settings-provider";

const offlineText = "ইন্টারনেট সংযোগে সমস্যা হয়েছে। আপনার তথ্য ঠিক আছে, আবার অর্ডার বাটনে চাপুন।";

type Item = { variant_id: string; quantity: number; landing?: string; pack?: string };

const methodLabel: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  sslcommerz: "কার্ড / ব্যাংক (SSLCommerz)",
};

/** What a shopper sees when the order was received but is waiting for our team. Never any detail about why. */
export function ReceivedNotice({ message }: { message: string }) {
  return (
    <div role="status" className="rounded-lg border bg-card p-6 text-center font-sans">
      <p className="text-lg font-bold">ধন্যবাদ!</p>
      <p className="mt-2 text-muted-foreground">{message}</p>
    </div>
  );
}

const policy = (href: string, label: string) => (
  <a href={href} target="_blank" className="underline underline-offset-2 hover:text-foreground">
    {label}
  </a>
);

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
  summaryPosition = "side",
  submitLabel = "অর্ডার নিশ্চিত করুন",
}: {
  items: Item[];
  methods: Record<string, boolean>;
  source?: string;
  fees?: DeliveryFees;
  onPlaced?: () => void;
  /** Called instead of showing the notice here, when the page that owns the cart wants to show it itself. */
  onReceived?: (message: string) => void;
  onQuantity?: (variantId: string, quantity: number) => void;
  onRemove?: (variantId: string) => void;
  /** Saved details of a signed-in customer; the shopper can still change every field. */
  prefill?: { name: string; phone: string; email: string; address: AddressValue };
  summaryPosition?: "side" | "inline";
  submitLabel?: string;
}) {
  const router = useRouter();
  const uiText = useUiText();
  const [contact, setContact] = useState({
    name: prefill?.name ?? "",
    phone: prefill?.phone ?? "",
    email: "",
    note: "",
  });
  const [address, setAddress] = useState<AddressValue>(
    prefill?.address && (prefill.address.district === "Dhaka" || prefill.address.district === "Outside Dhaka")
      ? prefill.address
      : { ...simpleValues.outside, address: prefill?.address?.address ?? "" },
  );
  // Keep the fixed order of methodLabel, whatever order the server lists the methods in.
  const enabled = Object.keys(methodLabel).filter((k) => methods[k]);
  const [payment] = useState(enabled[0] ?? "cod");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  /** The order button was pressed before the total was known. */
  const [early, setEarly] = useState(false);
  /** Set when the order was received but is waiting for a check by our team. Shown as plain text, no details. */
  const [received, setReceived] = useState("");
  const [placing, startPlacing] = useTransition();
  const itemsKey = JSON.stringify(items);
  const latest = useQuote(itemsKey, address.district, address.area);
  const { setQuote, quoting } = latest;
  // An amount worked out for another district must not stand on the order button.
  const quote = latest.failed ? null : latest.quote;
  const inSync =
    !!quote && quote.lines.every((l) => items.find((i) => i.variant_id === l.variant_id)?.quantity === l.quantity);
  const calculating = !latest.failed && !quote?.errors.length && (!quote?.zone || quoting || !inSync);
  /** Why the order can't be placed right now, or null when the total stands. */
  const notYet = quote?.errors[0]
    ? (quoteErrorText[quote.errors[0].code] ?? "এই পণ্যগুলো এখন অর্ডার করা যাচ্ছে না।")
    : latest.failed
      ? offlineText
      : calculating
        ? "মোট দাম হিসাব হচ্ছে, একটু অপেক্ষা করুন।"
        : null;
  const draftKey = useRef<string | null>(null);
  const checkoutKey = useRef<string | null>(null);
  /** An invisible field people never fill; simple bots do. */
  const trap = useRef<HTMLInputElement>(null);

  useEffect(() => {
    draftKey.current = sessionId(`sm.draft.${source}`);
    checkoutKey.current = sessionId(`sm.checkout.${source}`);
  }, [source]);

  // Prices on the inside/outside Dhaka choice, worked out for this order's products.
  const [liveFees, setLiveFees] = useState<DeliveryFees | undefined>(undefined);
  useEffect(() => {
    const parsed = JSON.parse(itemsKey) as Item[];
    if (!parsed.length || !fees) return;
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
  }, [itemsKey, fees]);

  // Tracking: one event each, no personal details. The quote comes from the database, so prices are real.
  const tracked: TrackedItem[] = useMemo(
    () =>
      (quote?.lines ?? []).map((l) => ({
        item_id: l.tracking_id ?? l.product_id,
        item_name: l.name,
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
    if (tracked.length && !quote?.errors.length) track("begin_checkout", tracked, { key: `begin_checkout:${source}` });
  }, [tracked, quote, source]);
  useEffect(() => {
    if (tracked.length && quote?.zone && address.district)
      track("add_shipping_info", tracked, { key: `add_shipping_info:${source}` });
  }, [tracked, quote, address.district, source]);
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
  const draft = useMemo(
    () => ({ ...contact, ...address, items: JSON.parse(itemsKey) as Item[] }),
    [contact, address, itemsKey],
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!draftKey.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveDraftAction({
        draftKey: draftKey.current!,
        source,
        name: draft.name,
        phone: draft.phone,
        email: draft.email,
        division: draft.division,
        district: draft.district,
        area: draft.area,
        address: draft.address,
        note: draft.note,
        items: draft.items,
        attribution: readAttribution(),
      })
        .then(() => {
          if (draft.phone.replace(/\D/g, "").length >= 11 && trackedRef.current.length)
            track("checkout_incomplete", trackedRef.current, { key: `checkout_incomplete:${source}`, step: "details" });
        })
        .catch(() => {});
    }, 1200);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [draft, source]);

  const validate = useCallback(() => {
    const e: Record<string, string> = {};
    if (contact.name.trim().length < 2) e.name = "আপনার নাম লিখুন";
    if (!isBdPhone(contact.phone)) e.phone = "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)";
    if (contact.email && !/^\S+@\S+\.\S+$/.test(contact.email)) e.email = "সঠিক ইমেইল ঠিকানা দিন";
    // In the order of the page: the first one gets the focus.
    if (address.address.trim().length < 5) e.address = "আপনার সম্পূর্ণ ঠিকানা লিখুন";
    if (!address.district) e.district = "ডেলিভারি এলাকা নির্বাচন করুন";
    return e;
  }, [contact, address]);

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`co-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setEarly(!!notYet);
    if (notYet || !quote) return;
    startPlacing(async () => {
      // A lost connection must not throw the typed details away. The same checkout key is sent again on a retry, so an
      // order that did reach the server is returned, never placed twice.
      const res = await placeOrderAction({
        checkoutKey: checkoutKey.current!,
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
        setFormError(offlineText);
        return;
      }
      if (res.ok) {
        resetSessionId(`sm.checkout.${source}`);
        resetSessionId(`sm.draft.${source}`);
        onPlaced?.();
        router.push(`/order/${encodeURIComponent(res.number)}?t=${res.token}`);
        return;
      }
      if (res.pending) {
        resetSessionId(`sm.checkout.${source}`);
        resetSessionId(`sm.draft.${source}`);
        if (onReceived) onReceived(res.error);
        else setReceived(res.error);
        return;
      }
      if (res.quote) setQuote(res.quote);
      if (res.field) setErrors((x) => ({ ...x, [res.field!]: res.error }));
      setFormError(res.error);
    });
  };

  const fieldErr = (k: string) =>
    errors[k] ? (
      <p id={`co-${k}-err`} className="mt-1 text-sm text-destructive">
        {errors[k]}
      </p>
    ) : null;

  const summary = (
    <div className="rounded-lg border bg-card p-4">
      <h2 className="mb-4 font-sans text-xl font-bold">অর্ডারের সারসংক্ষেপ</h2>
      <OrderSummary
        quote={quote}
        items={items}
        pending={quoting}
        failed={latest.failed}
        onQuantity={onQuantity}
        onRemove={removeLine}
        deliveryTime={uiText.deliveryTime}
      />
    </div>
  );

  if (received) return <ReceivedNotice message={received} />;

  return (
    <form
      lang="bn"
      onSubmit={submit}
      noValidate
      className={
        summaryPosition === "side"
          ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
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
        <section className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
          <div>
            <Label htmlFor="co-name" className="text-base font-semibold">
              আপনার নাম<span className="text-destructive">*</span>
            </Label>
            <Input
              id="co-name"
              autoComplete="name"
              className="h-12 text-base"
              placeholder="আপনার সম্পূর্ণ নাম লিখুন"
              value={contact.name}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "co-name-err" : undefined}
              onChange={(e) => setContact({ ...contact, name: e.target.value })}
              maxLength={120}
              required
            />
            {fieldErr("name")}
          </div>
          <div>
            <Label htmlFor="co-phone" className="text-base font-semibold">
              আপনার মোবাইল নম্বর<span className="text-destructive">*</span>
            </Label>
            <div className="flex">
              <span className="grid h-12 place-items-center rounded-l-md border border-r-0 bg-secondary px-4 font-medium">
                +88
              </span>
              <Input
                id="co-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                className="h-12 rounded-l-none text-base"
                placeholder="১১ ডিজিটের মোবাইল নম্বর লিখুন"
                value={contact.phone}
                aria-invalid={!!errors.phone}
                aria-describedby={errors.phone ? "co-phone-err" : undefined}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                maxLength={14}
                required
              />
            </div>
            {fieldErr("phone")}
          </div>
          <AddressFields
            value={address}
            onChange={setAddress}
            errors={errors}
            simple
            fees={fees ? (liveFees ?? fees) : undefined}
          />
        </section>

        {summaryPosition === "inline" ? summary : null}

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
            {early ? (notYet ?? `মোট ${formatBDT(quote?.total ?? 0)}। অর্ডার নিশ্চিত করতে আবার চাপুন।`) : formError}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="h-12 w-full text-base font-bold"
          disabled={placing || !items.length}
        >
          {placing ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {placing ? "অর্ডার হচ্ছে…" : `${submitLabel}${quote?.zone ? ` (${formatBDT(quote.total)})` : ""}`}
        </Button>
        {/* These open beside the form, so nothing typed is lost. */}
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          অর্ডার করলে আপনি আমাদের {policy("/terms", "শর্তাবলী")} ও {policy("/return-refund-policy", "রিটার্ন পলিসি")} মেনে
          নিচ্ছেন। আপনার তথ্য কীভাবে ব্যবহার হয়: {policy("/privacy-policy", "গোপনীয়তা নীতি")}।
        </p>
      </div>
      {summaryPosition === "side" ? <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside> : null}
    </form>
  );
}
