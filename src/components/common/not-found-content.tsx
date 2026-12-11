import Link from "next/link";
import { Button } from "@/components/ui/button";

export function NotFoundContent() {
  return (
    <div className="max-w-sm space-y-4">
      <p className="font-numeric text-5xl text-ink-3">404</p>
      <h2 className="text-xl font-semibold">This page doesn’t exist.</h2>
      <p className="text-sm text-ink-3">The link may be old, or the module may have moved.</p>
      <Button asChild variant="secondary">
        <Link href="/home">Back to Home</Link>
      </Button>
    </div>
  );
}
