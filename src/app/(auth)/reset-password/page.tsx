import type { Metadata } from "next";
import { PasswordForm } from "@/components/settings/account-forms";

export const metadata: Metadata = { title: "Set a new password" };

/**
 * Reached from the reset email via /auth/callback, which signs the user in.
 * Signed-out visitors are sent to sign-in by the proxy.
 */
export default function ResetPasswordPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-light tracking-tight">Set a new password</h1>
        <p className="text-sm leading-relaxed text-ink-3">Choose a password you don&apos;t use anywhere else. You&apos;ll stay signed in afterwards.</p>
      </div>
      <PasswordForm mode="reset" />
    </div>
  );
}
