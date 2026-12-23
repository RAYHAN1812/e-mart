"use client";
import { useActionState, useRef, useState } from "react";
import { Trap } from "@/components/store/trap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { requestPasswordReset, signIn, signUp, updatePassword, updateProfile, type AuthState } from "./auth-actions";

function Feedback({ state }: { state: AuthState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.error}
      </p>
    );
  if (state.message)
    return (
      <p role="status" className="rounded-md bg-success/10 p-3 text-sm text-success">
        {state.message}
      </p>
    );
  return null;
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={props.id}>{label}</Label>
      <Input {...props} />
    </div>
  );
}

type Mode = "signin" | "signup" | "forgot";

export function AuthPanel({ next, linkError }: { next?: string; linkError?: boolean }) {
  const [mode, setMode] = useState<Mode>("signin");
  const tabs = useRef<Partial<Record<Mode, HTMLButtonElement | null>>>({});
  const other = mode === "signin" ? "signup" : "signin";
  return (
    <div className="rounded-2xl border bg-background p-6 sm:p-8">
      {mode !== "forgot" ? (
        <div
          role="tablist"
          aria-label="Account"
          className="mb-6 grid grid-cols-2 rounded-full bg-secondary p-1 text-sm font-medium"
        >
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              ref={(el) => {
                tabs.current[m] = el;
              }}
              id={`auth-tab-${m}`}
              role="tab"
              type="button"
              aria-selected={mode === m}
              aria-controls="auth-panel"
              tabIndex={mode === m ? 0 : -1}
              onClick={() => setMode(m)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                setMode(other);
                tabs.current[other]?.focus();
              }}
              className={cn("rounded-full py-2", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {m === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>
      ) : null}
      <div
        id="auth-panel"
        role={mode === "forgot" ? undefined : "tabpanel"}
        aria-labelledby={mode === "forgot" ? undefined : `auth-tab-${mode}`}
      >
        {linkError && mode === "signin" ? (
          <p role="alert" className="mb-4 text-sm text-destructive">
            That link has expired or was already used. Sign in or request a new one.
          </p>
        ) : null}
        {mode === "signin" ? (
          <SignInForm next={next} onForgot={() => setMode("forgot")} />
        ) : mode === "signup" ? (
          <SignUpForm next={next} />
        ) : (
          <ForgotForm onBack={() => setMode("signin")} />
        )}
      </div>
    </div>
  );
}

function SignInForm({ next, onForgot }: { next?: string; onForgot: () => void }) {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="email" name="email" label="Email" type="email" autoComplete="email" required />
      <Field id="password" name="password" label="Password" type="password" autoComplete="current-password" required />
      <button type="button" onClick={onForgot} className="-mt-2 w-fit text-sm text-primary hover:underline">
        Forgot password?
      </button>
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

function SignUpForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.message) return <Feedback state={state} />;
  return (
    <form action={action} className="relative grid gap-4">
      <Trap />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="full_name" name="full_name" label="Full name" autoComplete="name" required />
      <Field id="su-email" name="email" label="Email" type="email" autoComplete="email" required />
      <Field
        id="su-password"
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        aria-describedby="pw-hint"
      />
      <p id="pw-hint" className="-mt-2 text-xs text-muted-foreground">
        At least 8 characters.
      </p>
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

function ForgotForm({ onBack }: { onBack: () => void }) {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return (
    <form action={action} className="grid gap-4">
      <h2 className="font-display text-xl">Reset your password</h2>
      <p className="text-sm text-muted-foreground">
        Enter your email and we&apos;ll send you a link to choose a new password.
      </p>
      <Field id="fp-email" name="email" label="Email" type="email" autoComplete="email" required />
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <button type="button" onClick={onBack} className="text-sm text-primary hover:underline">
        Back to sign in
      </button>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {});
  return (
    <form action={action} className="grid gap-4">
      <Field
        id="password"
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}

export function ProfileForm({ fullName, phone, email }: { fullName: string; phone: string; email: string }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  return (
    <form action={action} className="grid max-w-md gap-4">
      <Field id="email-ro" label="Email" value={email} readOnly disabled />
      <Field id="full_name" name="full_name" label="Full name" defaultValue={fullName} autoComplete="name" required />
      <Field
        id="phone"
        name="phone"
        label="Mobile number"
        type="tel"
        defaultValue={phone}
        autoComplete="tel"
        placeholder="01XXXXXXXXX"
      />
      <Feedback state={state} />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Save details"}
      </Button>
    </form>
  );
}
