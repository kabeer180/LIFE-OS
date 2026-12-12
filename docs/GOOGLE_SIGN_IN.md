# Google sign-in

"Continue with Google" sits on `/sign-in` and `/sign-up`. It uses Supabase Auth's Google provider with the PKCE flow:

1. The button calls the `signInWithGoogle` Server Action, which asks Supabase for Google's consent URL (with `prompt=select_account`) and stores the PKCE verifier in a cookie.
2. Google sends the person back through Supabase to `/auth/callback?via=google&next=…`, which exchanges the code for a session.
3. A first-time Google user gets a profile from the existing `handle_new_user` trigger (time zone `UTC`, no name), so the app sends them to `/onboarding`, which prefills their Google name and detected time zone for them to confirm.
4. A cancelled or failed sign-in lands on `/sign-in?error=google` with a message.

The pages ask Supabase (`GET /auth/v1/settings`) whether Google is turned on. Until it is, the button is disabled and says so, so it never leads to an error page.

If someone already has an email account and signs in with Google using the same verified address, Supabase links the two identities to the same user.

## Turning it on (one time, by hand)

The client secret lives only in Supabase. Never put it in the repo or in a `NEXT_PUBLIC_*` variable.

**Google Cloud console** (console.cloud.google.com)

1. Create or pick a project. Under **Google Auth Platform → Branding**, set the app name (LifeOS), support email and the authorized domain `supabase.co`.
2. Under **Audience**, choose **External**. While it is in **Testing**, only listed test users can sign in; choose **Publish app** to let anyone sign in.
3. Under **Clients → Create client**, pick **Web application** and add:
   - Authorized JavaScript origins: `https://lifeos-smoky-eight.vercel.app` (and `http://localhost:3000` for local work)
   - Authorized redirect URI: `https://dtjwyjggtjgjwcgmjoob.supabase.co/auth/v1/callback`
4. Copy the client ID and client secret.

**Supabase dashboard** (project LifeOS)

1. **Authentication → Sign In / Providers → Google**: turn it on and paste the client ID and secret. Save.
2. **Authentication → URL Configuration**:
   - Site URL: `https://lifeos-smoky-eight.vercel.app`
   - Redirect URLs: add `https://lifeos-smoky-eight.vercel.app/**`, `https://*-breaking-bugs1.vercel.app/**` (Vercel previews) and `http://localhost:3000/**`.

No redeploy is needed: the button turns on as soon as Supabase reports the provider as enabled.

## Local development

Set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in your shell, set `auth.external.google.enabled` to `true` in `supabase/config.jsonc`, add `http://127.0.0.1:54321/auth/v1/callback` as a redirect URI on the Google client, then `npm run db:start`.
