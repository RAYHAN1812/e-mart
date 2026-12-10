import type { Metadata } from "next";
import { NewPasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto grid max-w-md gap-6 px-4 py-12">
      <h1 className="font-display text-3xl font-medium">Choose a new password</h1>
      <NewPasswordForm />
    </div>
  );
}
