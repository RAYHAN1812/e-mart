"use client";
import { useActionState, useState } from "react";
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
  return (
    <div className="rounded-2xl border bg-background p-6 sm:p-8">
      {mode !== "forgot" ? (
        <div
          role="tablist"
          aria-label="অ্যাকাউন্ট"
          className="mb-6 grid grid-cols-2 rounded-full bg-secondary p-1 text-sm font-medium"
        >
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("rounded-full py-2", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {m === "signin" ? "সাইন ইন" : "অ্যাকাউন্ট খুলুন"}
            </button>
          ))}
        </div>
      ) : null}
      {linkError && mode === "signin" ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে। সাইন ইন করুন বা নতুন লিংক চান।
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
  );
}

function SignInForm({ next, onForgot }: { next?: string; onForgot: () => void }) {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="email" name="email" label="ইমেইল" type="email" autoComplete="email" required />
      <Field id="password" name="password" label="পাসওয়ার্ড" type="password" autoComplete="current-password" required />
      <button type="button" onClick={onForgot} className="-mt-2 w-fit text-sm text-primary hover:underline">
        পাসওয়ার্ড ভুলে গেছেন?
      </button>
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "সাইন ইন হচ্ছে…" : "সাইন ইন"}
      </Button>
    </form>
  );
}

function SignUpForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.message) return <Feedback state={state} />;
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="full_name" name="full_name" label="পুরো নাম" autoComplete="name" required />
      <Field id="su-email" name="email" label="ইমেইল" type="email" autoComplete="email" required />
      <Field
        id="su-password"
        name="password"
        label="পাসওয়ার্ড"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        aria-describedby="pw-hint"
      />
      <p id="pw-hint" className="-mt-2 text-xs text-muted-foreground">
        অন্তত ৮ অক্ষর।
      </p>
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "অ্যাকাউন্ট খোলা হচ্ছে…" : "অ্যাকাউন্ট খুলুন"}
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
      <Field id="fp-email" name="email" label="ইমেইল" type="email" autoComplete="email" required />
      <Feedback state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "পাঠানো হচ্ছে…" : "রিসেট লিংক পাঠান"}
      </Button>
      <button type="button" onClick={onBack} className="text-sm text-primary hover:underline">
        সাইন ইনে ফিরে যান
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
        label="নতুন পাসওয়ার্ড"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "সংরক্ষণ হচ্ছে…" : "নতুন পাসওয়ার্ড সংরক্ষণ করুন"}
      </Button>
    </form>
  );
}

export function ProfileForm({ fullName, phone, email }: { fullName: string; phone: string; email: string }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  return (
    <form action={action} className="grid max-w-md gap-4">
      <Field id="email-ro" label="ইমেইল" value={email} readOnly disabled />
      <Field id="full_name" name="full_name" label="পুরো নাম" defaultValue={fullName} autoComplete="name" required />
      <Field
        id="phone"
        name="phone"
        label="মোবাইল নম্বর"
        type="tel"
        defaultValue={phone}
        autoComplete="tel"
        placeholder="01XXXXXXXXX"
      />
      <Feedback state={state} />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "সংরক্ষণ হচ্ছে…" : "তথ্য সংরক্ষণ করুন"}
      </Button>
    </form>
  );
}
