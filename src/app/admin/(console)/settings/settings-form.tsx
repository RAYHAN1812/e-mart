"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { keepValues } from "@/lib/keep-values";
import { mediaUrl } from "@/lib/media";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn } from "@/lib/utils";
import { uploadSiteImage } from "../content/actions";
import type { SettingsState } from "./actions";

export const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60";
export const area =
  "min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-60";

/** Lets a control that changes without typing (an uploaded picture) tell the form about it. */
const Touch = createContext<() => void>(() => {});

const snapshot = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form).entries()].filter(([k, v]) => k !== "versions" && typeof v === "string"));

/**
 * The shell every settings form uses: Save, Undo changes, the result message, a warning before leaving with unsaved
 * changes, and `versions` so a save can't overwrite what someone else changed in the meantime.
 */
export function SettingsForm({
  action,
  versions,
  label,
  readOnly,
  confirm,
  className,
  children,
}: {
  action: (s: SettingsState, f: FormData) => Promise<SettingsState>;
  versions: string;
  label: string;
  readOnly: boolean;
  /** Returns a question to ask before saving, for changes that matter right away. */
  confirm?: (f: FormData) => string | null;
  className?: string;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const saved = useRef("");
  const [dirty, setDirty] = useState(false);
  const [round, setRound] = useState(0);
  const [note, setNote] = useState<SettingsState>({});
  // After React has drawn the change, so fields that depend on each other are read as they now are.
  const touch = () =>
    setTimeout(() => {
      if (form.current) setDirty(snapshot(form.current) !== saved.current);
    }, 0);
  const [, run, pending] = useActionState(async (prev: SettingsState, f: FormData) => {
    const r = await action(prev, f);
    if (r.ok) {
      saved.current = JSON.stringify([...f.entries()].filter(([k, v]) => k !== "versions" && typeof v === "string"));
      touch();
    }
    setNote(r);
    return r;
  }, {});
  useEffect(() => {
    if (form.current) saved.current = snapshot(form.current);
  }, [round]);
  useUnsavedWarning(dirty && !readOnly);

  return (
    <form
      ref={form}
      onChange={() => {
        setNote({});
        touch();
      }}
      onSubmit={(e) => {
        const question = confirm?.(new FormData(e.currentTarget));
        if (question && !window.confirm(question)) return e.preventDefault();
        keepValues(run)(e);
      }}
      className="space-y-4"
    >
      <input type="hidden" name="versions" value={versions} readOnly />
      <Touch value={touch}>
        <fieldset disabled={readOnly} key={round} className={cn("grid min-w-0 gap-3 sm:grid-cols-2", className)}>
          {children}
        </fieldset>
      </Touch>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : label}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending || !dirty}
            onClick={() => {
              setRound((n) => n + 1);
              setDirty(false);
              setNote({});
            }}
          >
            Undo changes
          </Button>
          {note.error ? (
            <span role="alert" className="text-sm text-destructive">
              {note.error}
            </span>
          ) : note.ok && !dirty ? (
            <span role="status" className="text-sm text-success">
              {note.ok}
            </span>
          ) : dirty ? (
            <span className="text-sm text-muted-foreground">You have unsaved changes.</span>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

export function F({
  label,
  hint,
  wide,
  ...p
}: { label: string; hint?: string; wide?: boolean } & React.ComponentProps<"input">) {
  return (
    <label className={cn("grid content-start gap-1 text-sm", wide && "sm:col-span-2")}>
      {label}
      <input className={field} {...p} />
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function Area({ label, hint, ...p }: { label: string; hint?: string } & React.ComponentProps<"textarea">) {
  return (
    <label className="grid gap-1 text-sm sm:col-span-2">
      {label}
      <textarea className={area} {...p} />
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/** An on/off setting shown as a switch. It is a checkbox underneath, so keyboards and screen readers work as usual. */
export function Switch({ label, hint, ...p }: { label: string; hint?: ReactNode } & React.ComponentProps<"input">) {
  return (
    <label className="flex items-start gap-3 text-sm sm:col-span-2">
      <input
        type="checkbox"
        role="switch"
        className="relative mt-0.5 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
        {...p}
      />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-md border p-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      {hint ? <p className="text-xs text-muted-foreground sm:col-span-2">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

/** Upload, replace or remove one picture. The new picture is used only after the form is saved. */
export function ImageField({
  name,
  label,
  hint,
  value,
  fallback,
  wide = false,
}: {
  name: string;
  label: string;
  hint: string;
  value: string | null;
  /** What the shop uses while nothing is uploaded. */
  fallback?: string;
  wide?: boolean;
}) {
  const touch = useContext(Touch);
  const [url, setUrl] = useState(value ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const shown = url || fallback;
  const set = (v: string) => {
    setUrl(v);
    touch();
  };
  return (
    <div className="grid content-start gap-2 text-sm">
      <span>{label}</span>
      <input type="hidden" name={name} value={url} readOnly />
      <div
        className={cn(
          "flex h-20 items-center justify-center overflow-hidden rounded-md border bg-secondary/40 p-2",
          wide ? "w-40" : "w-20",
        )}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small admin preview of any size of picture
          <img src={shown} alt={`${label} preview`} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-muted-foreground">None</span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif"
        aria-label={`Upload ${label.toLowerCase()}`}
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          setError("");
          const form = new FormData();
          form.set("file", file);
          const r = await uploadSiteImage(form).catch(() => ({ error: "Upload failed. Try again.", path: undefined }));
          setBusy(false);
          if (r.path) set(mediaUrl(r.path, "site-media") ?? "");
          else setError(r.error ?? "Upload failed. Try again.");
        }}
      />
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : url ? "Replace" : "Upload"}
        </Button>
        {url ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => set("")}>
            Remove
          </Button>
        ) : null}
      </div>
      <span className="text-xs text-muted-foreground">{hint}</span>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}
