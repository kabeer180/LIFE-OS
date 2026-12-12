import { isGoogleSignInEnabled } from "@/lib/auth/providers";
import { GoogleSignInButton } from "./google-sign-in";

/** Server part: checks with Supabase whether Google sign-in is on, then renders the button. */
export async function GoogleSignInSection({ next }: { next?: string }) {
  const enabled = await isGoogleSignInEnabled();
  return <GoogleSignInButton next={next} enabled={enabled} />;
}
