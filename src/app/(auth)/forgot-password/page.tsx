import Link from "next/link";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-light tracking-tight">Forgot your password?</h1>
        <p className="text-sm leading-relaxed text-ink-3">Enter the email you signed up with and LifeOS will send you a link to set a new one.</p>
      </div>
      <ForgotPasswordForm />
      <p className="text-sm text-ink-3">
        Remembered it?{" "}
        <Link href="/sign-in" className="text-ink-1 underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
