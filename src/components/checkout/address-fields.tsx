"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dhakaAreas, divisions } from "@/lib/bd-locations";

export type AddressValue = { division: string; district: string; area: string; address: string };

const selectClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive md:text-sm";

/**
 * Division, district and area. Nothing is pre-selected, so the shopper always chooses where the
 * parcel goes and no delivery charge is assumed.
 */
export function AddressFields({
  value,
  onChange,
  errors = {},
  idPrefix = "co",
}: {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  errors?: Partial<Record<keyof AddressValue, string>>;
  idPrefix?: string;
}) {
  const division = divisions.find((d) => d.value === value.division);
  const isDhaka = value.district === "Dhaka";
  const err = (k: keyof AddressValue) =>
    errors[k] ? (
      <p id={`${idPrefix}-${k}-err`} className="mt-1 text-sm text-destructive">
        {errors[k]}
      </p>
    ) : null;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div>
        <Label htmlFor={`${idPrefix}-division`}>বিভাগ</Label>
        <select
          id={`${idPrefix}-division`}
          className={selectClass}
          value={value.division}
          aria-invalid={!!errors.division}
          onChange={(e) => onChange({ ...value, division: e.target.value, district: "", area: "" })}
          required
        >
          <option value="">বিভাগ বেছে নিন</option>
          {divisions.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        {err("division")}
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-district`}>জেলা</Label>
        <select
          id={`${idPrefix}-district`}
          className={selectClass}
          value={value.district}
          disabled={!division}
          aria-invalid={!!errors.district}
          onChange={(e) => onChange({ ...value, district: e.target.value, area: "" })}
          required
        >
          <option value="">{division ? "জেলা বেছে নিন" : "আগে বিভাগ বেছে নিন"}</option>
          {division?.districts.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        {err("district")}
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-area`}>{isDhaka ? "থানা / এলাকা" : "উপজেলা / এলাকা"}</Label>
        {isDhaka ? (
          <select
            id={`${idPrefix}-area`}
            className={selectClass}
            value={value.area}
            aria-invalid={!!errors.area}
            onChange={(e) => onChange({ ...value, area: e.target.value })}
            required
          >
            <option value="">এলাকা বেছে নিন</option>
            {dhakaAreas.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        ) : (
          <Input
            id={`${idPrefix}-area`}
            value={value.area}
            disabled={!value.district}
            aria-invalid={!!errors.area}
            placeholder="যেমন: সদর"
            maxLength={120}
            onChange={(e) => onChange({ ...value, area: e.target.value })}
            required
          />
        )}
        {err("area")}
      </div>
      <div className="sm:col-span-3">
        <Label htmlFor={`${idPrefix}-address`}>পূর্ণ ঠিকানা</Label>
        <textarea
          id={`${idPrefix}-address`}
          className="flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive md:text-sm"
          value={value.address}
          aria-invalid={!!errors.address}
          placeholder="বাড়ি নম্বর, রোড, মহল্লা, কাছের পরিচিত জায়গা"
          maxLength={300}
          onChange={(e) => onChange({ ...value, address: e.target.value })}
          required
        />
        {err("address")}
      </div>
    </div>
  );
}
