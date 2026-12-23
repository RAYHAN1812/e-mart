"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PictureField, stillUploading, WAIT_FOR_PICTURE } from "@/components/admin/picture-field";
import type { Shape } from "@/components/admin/photo-editor";
import { Button } from "@/components/ui/button";
import { keepValues } from "@/lib/keep-values";
import { mediaUrl, storagePath } from "@/lib/media";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn } from "@/lib/utils";
import { tryAction } from "@/lib/try-action";
import { whenLive } from "@/lib/when-live";
import type { SettingsState } from "./actions";

export const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60";
export const area =
  "min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-60";

/** Lets a control that changes without typing (an uploaded picture) tell the form about it. */
const Touch = createContext<() => void>(() => {});
export const useTouch = () => useContext(Touch);

const values = (data: FormData) =>
  JSON.stringify(
    [...data.entries()].filter(([k, v]) => !["versions", "uploaded"].includes(k) && typeof v === "string"),
  );
const snapshot = (form: HTMLFormElement) => values(new FormData(form));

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
    const r: SettingsState = await whenLive(await tryAction(action(prev, f)));
    if (r.ok) {
      saved.current = values(f);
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
        if (stillUploading(e.currentTarget)) {
          setNote({ error: WAIT_FOR_PICTURE });
          return e.preventDefault();
        }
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

/** One picture in a settings form. The new picture is used only after the form is saved. */
export function ImageField({
  name,
  label,
  hint,
  value,
  fallback,
  shapes,
}: {
  name: string;
  label: string;
  hint: string;
  /** The full address, as it is stored in the settings. */
  value: string | null;
  /** What the shop uses while nothing is uploaded. */
  fallback?: string;
  shapes?: Shape[];
}) {
  const touch = useTouch();
  const [url, setUrl] = useState(value ?? "");
  const [uploaded, setUploaded] = useState<string[]>([]);
  return (
    <div className="min-w-0">
      <input type="hidden" name={name} value={url} readOnly />
      {uploaded.map((path) => (
        <input key={path} type="hidden" name="uploaded" value={path} readOnly />
      ))}
      <PictureField
        key={value}
        label={label}
        hint={hint}
        area="site"
        value={storagePath(url, "site-media")}
        fallback={fallback}
        shapes={shapes}
        onUploaded={(path) => setUploaded((all) => (all.includes(path) ? all : [...all, path]))}
        onChange={(p) => {
          setUrl(mediaUrl(p.path, "site-media") ?? "");
          touch();
        }}
      />
    </div>
  );
}
