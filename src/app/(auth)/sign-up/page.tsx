import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/auth-forms";
import { SetupNotice } from "@/components/auth/setup-notice";
import { AuthDivider, GoogleSignInFallback } from "@/components/auth/google-sign-in";
import { GoogleSignInSection } from "@/components/auth/google-sign-in-section";
import { isEmailSignUpEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  const emailSignUp = isEmailSignUpEnabled();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-light tracking-tight">Start your LifeOS</h1>
        <p className="text-sm text-ink-3">One place for your day, goals, knowledge and growth.</p>
      </div>
      <SetupNotice />
      <div className="space-y-6">
        <Suspense fallback={<GoogleSignInFallback />}>
          <GoogleSignInSection />
        </Suspense>
        {emailSignUp && (
          <>
            <AuthDivider />
            <SignUpForm />
          </>
        )}
      </div>
      <p className="text-sm text-ink-3">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-ink-1 underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
