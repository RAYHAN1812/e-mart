"use client";
import { Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deliveryFeesAction, placeOrderAction, quoteAction, saveDraftAction } from "@/app/(store)/checkout/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bdPhone, quoteErrorText } from "@/lib/checkout/schema";
import type { Quote } from "@/lib/checkout/types";
import { formatBDT } from "@/lib/money";
import { readAttribution, resetSessionId, sessionId } from "@/lib/stores/attribution";
import { AddressFields, type DeliveryFees, type AddressValue } from "./address-fields";
import { OrderSummary } from "./order-summary";

type Item = { variant_id: string; quantity: number };

const methodLabel: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  sslcommerz: "কার্ড / ব্যাংক (SSLCommerz)",
};

export function CheckoutForm({
  items,
  methods,
  source = "checkout",
  fees,
  onPlaced,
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
  onQuantity?: (variantId: string, quantity: number) => void;
  onRemove?: (variantId: string) => void;
  /** Saved details of a signed-in customer; the shopper can still change every field. */
  prefill?: { name: string; phone: string; email: string; address: AddressValue };
  summaryPosition?: "side" | "inline";
  submitLabel?: string;
}) {
  const router = useRouter();
  const [contact, setContact] = useState({
    name: prefill?.name ?? "",
    phone: prefill?.phone ?? "",
    email: prefill?.email ?? "",
    note: "",
  });
  const [address, setAddress] = useState<AddressValue>(
    prefill?.address ?? { division: "", district: "", area: "", address: "" },
  );
  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  // Keep the fixed order of methodLabel, whatever order the server lists the methods in.
  const enabled = Object.keys(methodLabel).filter((k) => methods[k]);
  const [payment, setPayment] = useState(enabled[0] ?? "cod");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [placing, startPlacing] = useTransition();
  const [quoting, startQuoting] = useTransition();
  const itemsKey = JSON.stringify(items);
  const draftKey = useRef<string | null>(null);
  const checkoutKey = useRef<string | null>(null);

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
    deliveryFeesAction(parsed, appliedCoupon || undefined).then((f) => {
      if (alive && f) setLiveFees(f);
    });
    return () => {
      alive = false;
    };
  }, [itemsKey, appliedCoupon, fees]);

  // The one price and delivery calculation lives in the database; ask it whenever inputs change.
  useEffect(() => {
    const parsed = JSON.parse(itemsKey) as Item[];
    if (!parsed.length) return;
    let alive = true; // ignore an older answer that arrives after a newer one
    startQuoting(async () => {
      const q = await quoteAction(parsed, address.district, address.area, appliedCoupon || undefined);
      if (!alive) return;
      setQuote(q);
      if (q?.coupon_error) setErrors((e) => ({ ...e, coupon: "এই কুপনটি এই অর্ডারে প্রযোজ্য নয়।" }));
    });
    return () => {
      alive = false;
    };
  }, [itemsKey, address.district, address.area, appliedCoupon]);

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
      }).catch(() => {});
    }, 1200);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [draft, source]);

  const validate = useCallback(() => {
    const e: Record<string, string> = {};
    if (contact.name.trim().length < 2) e.name = "আপনার নাম লিখুন";
    if (!bdPhone.safeParse(contact.phone).success) e.phone = "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)";
    if (contact.email && !/^\S+@\S+\.\S+$/.test(contact.email)) e.email = "সঠিক ইমেইল ঠিকানা দিন";
    if (!address.division) e.division = "বিভাগ নির্বাচন করুন";
    if (!address.district) e.district = "জেলা নির্বাচন করুন";
    if (address.area.trim().length < 2) e.area = "এলাকা বা উপজেলা লিখুন";
    if (address.address.trim().length < 5) e.address = "আপনার সম্পূর্ণ ঠিকানা লিখুন";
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
    const inSync =
      !!quote && quote.lines.every((l) => items.find((i) => i.variant_id === l.variant_id)?.quantity === l.quantity);
    if (!quote || quoting || !inSync || quote.errors.length || !quote.zone) {
      setFormError(
        quote?.errors[0] ? (quoteErrorText[quote.errors[0].code] ?? "") : "মোট দাম হিসাব হচ্ছে, একটু অপেক্ষা করুন।",
      );
      return;
    }
    startPlacing(async () => {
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
        coupon: appliedCoupon || undefined,
        payment: payment as "cod",
        items: JSON.parse(itemsKey) as Item[],
        expectedTotal: quote.total,
        source,
        attribution: readAttribution(),
      });
      if (res.ok) {
        resetSessionId(`sm.checkout.${source}`);
        resetSessionId(`sm.draft.${source}`);
        onPlaced?.();
        router.push(`/order/${encodeURIComponent(res.number)}?t=${res.token}`);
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
      <h2 className="mb-4 font-display text-xl font-bold">অর্ডারের সারসংক্ষেপ</h2>
      <OrderSummary quote={quote} items={items} pending={quoting} onQuantity={onQuantity} onRemove={onRemove} />
    </div>
  );

  return (
    <form
      onSubmit={submit}
      noValidate
      className={summaryPosition === "side" ? "grid gap-6 lg:grid-cols-[1fr_380px]" : "space-y-6"}
    >
      <div className="space-y-6">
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
            fees={fees ? (liveFees ?? fees) : undefined}
          />
          <details className="text-sm" open={errors.email ? true : undefined}>
            <summary className="cursor-pointer font-medium text-muted-foreground">
              ইমেইল বা ডেলিভারি নোট যোগ করুন (ঐচ্ছিক)
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="co-email">ইমেইল</Label>
                <Input
                  id="co-email"
                  type="email"
                  autoComplete="email"
                  value={contact.email}
                  aria-invalid={!!errors.email}
                  onChange={(e) => setContact({ ...contact, email: e.target.value })}
                  maxLength={200}
                />
                {fieldErr("email")}
              </div>
              <div>
                <Label htmlFor="co-note">ডেলিভারি নোট</Label>
                <Input
                  id="co-note"
                  value={contact.note}
                  placeholder="যেমন: অফিস সময়ে ফোন করবেন"
                  onChange={(e) => setContact({ ...contact, note: e.target.value })}
                  maxLength={1000}
                />
              </div>
            </div>
          </details>
        </section>

        {summaryPosition === "inline" ? summary : null}

        <section className="space-y-3 rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold">পেমেন্ট</h2>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="পেমেন্ট পদ্ধতি">
            {enabled.map((m) => (
              <label
                key={m}
                className="flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5"
              >
                <input
                  type="radio"
                  name="payment"
                  value={m}
                  checked={payment === m}
                  onChange={() => setPayment(m)}
                  className="accent-[var(--brand-primary)]"
                />
                <span className="font-medium">{methodLabel[m] ?? m}</span>
              </label>
            ))}
          </div>
          {fieldErr("payment")}
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="co-coupon" className="sr-only">
                কুপন কোড
              </Label>
              <Input
                id="co-coupon"
                placeholder="কুপন কোড"
                value={coupon}
                aria-invalid={!!errors.coupon}
                onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                maxLength={32}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setErrors(({ coupon: _drop, ...rest }) => rest);
                setAppliedCoupon(coupon.trim());
              }}
            >
              প্রয়োগ করুন
            </Button>
          </div>
          {fieldErr("coupon")}
        </section>

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          অর্ডার সম্পূর্ণ না করলেও আপনার দেওয়া নাম, নম্বর ও ঠিকানা সংরক্ষিত হতে পারে, যাতে আমরা ফোন করে অর্ডার সম্পূর্ণ করতে
          সাহায্য করতে পারি। এই তথ্য আমরা কারো সাথে শেয়ার করি না।
        </p>

        {formError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {formError}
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
      </div>
      {summaryPosition === "side" ? <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside> : null}
    </form>
  );
}
