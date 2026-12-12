import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/auth-forms";
import { SetupNotice } from "@/components/auth/setup-notice";
import { AuthDivider, GoogleSignInFallback } from "@/components/auth/google-sign-in";
import { GoogleSignInSection } from "@/components/auth/google-sign-in-section";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-light tracking-tight">Welcome back</h1>
        <p className="text-sm text-ink-3">Sign in to your LifeOS.</p>
      </div>
      <SetupNotice />
      <Suspense
        fallback={
          <div className="space-y-6">
            <GoogleSignInFallback />
            <AuthDivider />
            <SignInForm />
          </div>
        }
      >
        <SignInWithParams searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-ink-3">
        <Link href="/forgot-password" className="text-ink-1 underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
      </p>
      <p className="text-sm text-ink-3">
        New here?{" "}
        <Link href="/sign-up" className="text-ink-1 underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

async function SignInWithParams({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = typeof params.error === "string" ? params.error : undefined;
  return (
    <>
      {error === "callback" && (
        <p role="alert" className="mb-4 text-sm text-signal">
          That sign-in link is invalid or has expired. Sign in with your password, or request a new link.
        </p>
      )}
      {error === "profile" && (
        <p role="alert" className="mb-4 text-sm text-signal">
          Your session pointed to an account that no longer exists, so you have been signed out.
        </p>
      )}
      {error === "google" && (
        <p role="alert" className="mb-4 text-sm text-signal">
          Google sign-in didn’t finish. Try again, or sign in with your email.
        </p>
      )}
      <div className="space-y-6">
        <Suspense fallback={<GoogleSignInFallback />}>
          <GoogleSignInSection next={next} />
        </Suspense>
        <AuthDivider />
        <SignInForm next={next} />
      </div>
    </>
  );
}
