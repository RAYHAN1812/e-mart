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
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  sslcommerz: "Card / bank (SSLCommerz)",
};

export function CheckoutForm({
  items,
  methods,
  source = "checkout",
  fees,
  onPlaced,
  summaryPosition = "side",
  submitLabel = "Confirm order",
}: {
  items: Item[];
  methods: Record<string, boolean>;
  source?: string;
  fees?: DeliveryFees;
  onPlaced?: () => void;
  summaryPosition?: "side" | "inline";
  submitLabel?: string;
}) {
  const router = useRouter();
  const [contact, setContact] = useState({ name: "", phone: "", email: "", note: "" });
  const [address, setAddress] = useState<AddressValue>({ division: "", district: "", area: "", address: "" });
  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const enabled = Object.entries(methods)
    .filter(([, on]) => on)
    .map(([k]) => k);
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
    startQuoting(async () => {
      const q = await quoteAction(parsed, address.district, address.area, appliedCoupon || undefined);
      setQuote(q);
      if (q?.coupon_error) setErrors((e) => ({ ...e, coupon: "This coupon doesn't apply to this order." }));
    });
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
    if (contact.name.trim().length < 2) e.name = "Enter a name";
    if (!bdPhone.safeParse(contact.phone).success) e.phone = "Enter a valid mobile number (01XXXXXXXXX)";
    if (contact.email && !/^\S+@\S+\.\S+$/.test(contact.email)) e.email = "Enter a valid email";
    if (!address.division) e.division = "Choose a division";
    if (!address.district) e.district = "Choose a district";
    if (address.area.trim().length < 2) e.area = "Enter area/upazila";
    if (address.address.trim().length < 5) e.address = "Enter your full address";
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
    if (!quote || quote.errors.length || !quote.zone) {
      setFormError(quote?.errors[0] ? (quoteErrorText[quote.errors[0].code] ?? "") : "Calculating the total, please wait.");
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
      <h2 className="mb-3 font-display text-lg font-bold">Order summary</h2>
      <OrderSummary quote={quote} pending={quoting} />
    </div>
  );

  return (
    <form
      onSubmit={submit}
      noValidate
      className={summaryPosition === "side" ? "grid gap-6 lg:grid-cols-[1fr_380px]" : "space-y-6"}
    >
      <div className="space-y-6">
        <section className="space-y-4 rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold">Your details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="co-name">Name</Label>
              <Input
                id="co-name"
                autoComplete="name"
                value={contact.name}
                aria-invalid={!!errors.name}
                onChange={(e) => setContact({ ...contact, name: e.target.value })}
                maxLength={120}
                required
              />
              {fieldErr("name")}
            </div>
            <div>
              <Label htmlFor="co-phone">Mobile number</Label>
              <Input
                id="co-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
                value={contact.phone}
                aria-invalid={!!errors.phone}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                maxLength={14}
                required
              />
              {fieldErr("phone")}
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="co-email">Email (optional)</Label>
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
          </div>
        </section>

        <section className="space-y-4 rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold">Delivery address</h2>
          <AddressFields value={address} onChange={setAddress} errors={errors} fees={fees ? (liveFees ?? fees) : undefined} />
          <div>
            <Label htmlFor="co-note">Delivery notes (optional)</Label>
            <Input
              id="co-note"
              value={contact.note}
              placeholder="e.g. Call during office hours"
              onChange={(e) => setContact({ ...contact, note: e.target.value })}
              maxLength={1000}
            />
          </div>
        </section>

        {summaryPosition === "inline" ? summary : null}

        <section className="space-y-3 rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold">Payment</h2>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
            {Object.keys(methodLabel).map((m) => {
              const on = enabled.includes(m);
              return (
                <label
                  key={m}
                  className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5 ${on ? "" : "cursor-not-allowed opacity-50"}`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={m}
                    checked={payment === m}
                    disabled={!on}
                    onChange={() => setPayment(m)}
                    className="accent-[var(--brand-primary)]"
                  />
                  <span className="font-medium">{methodLabel[m]}</span>
                  {!on ? <span className="ml-auto text-xs text-muted-foreground">Coming soon</span> : null}
                </label>
              );
            })}
          </div>
          {fieldErr("payment")}
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="co-coupon" className="sr-only">
                Coupon code
              </Label>
              <Input
                id="co-coupon"
                placeholder="Coupon code"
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
              Apply
            </Button>
          </div>
          {fieldErr("coupon")}
        </section>

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          Even if you don’t finish the order, the name, number and address you enter may be saved so we can call to help you complete
          the order. We never share this information with anyone.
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
          className="w-full text-base font-bold"
          disabled={placing || !items.length}
        >
          {placing ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {placing ? "Placing order…" : `${submitLabel}${quote?.zone ? ` (${formatBDT(quote.total)})` : ""}`}
        </Button>
      </div>
      {summaryPosition === "side" ? <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside> : null}
    </form>
  );
}
