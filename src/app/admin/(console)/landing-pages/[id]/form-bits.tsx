"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const fieldCls = "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
export const areaCls = "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
export const makeId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

export function SectionCard({
  icon: Icon,
  title,
  subtitle,
  children,
  action,
  id,
}: {
  id?: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-32 rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary/25 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-sm font-semibold">{title}</h2>
            {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>
        {action}
      </div>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

export function ColorInput({
  id,
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (hex: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          id={id}
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#006B43"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          disabled={disabled}
          className="h-9 w-12 cursor-pointer rounded border border-input bg-background p-0.5 disabled:opacity-50"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          maxLength={7}
          className="h-9 font-mono text-xs uppercase"
          aria-label={`${label} hex code`}
        />
      </div>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
