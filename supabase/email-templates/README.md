# Auth email templates (token_hash)

Default Supabase emails use `{{ .ConfirmationURL }}`, which lands on the app with a PKCE `?code=…` query. That only works in the **same browser** that started signup/reset. Opening the link from another device, an email app, or after cookies clear fails with a code-verifier error.

This app’s `/auth/confirm` page expects `token_hash` + `type` and calls `verifyOtp`, which works in any browser.

## Dashboard steps

1. Open [Authentication → Email Templates](https://supabase.com/dashboard/project/fwpjwnwdxhxurtcgkhrn/auth/templates) on **Irishnightlife** (and the same on `Irishnightlife_dev` if you use it).
2. Replace the **Confirm sign up** body with `confirm-signup.html`.
3. Replace the **Reset password** body with `reset-password.html`.
4. Under [URL Configuration](https://supabase.com/dashboard/project/fwpjwnwdxhxurtcgkhrn/auth/url-configuration):
   - **Site URL** = your live app origin (e.g. `https://irishnightlife.vercel.app`)
   - **Redirect URLs** include both production and local confirm paths, e.g.
     - `https://irishnightlife.vercel.app/auth/confirm**`
     - `http://localhost:3000/auth/confirm**`
5. Save, then **request a new** confirmation or reset email. Old `?code=` links stay broken.

## Why keep the button on `/auth/confirm`

Email scanners often prefetch links. The confirm page still requires a human click before `verifyOtp` runs, so prefetch does not burn the token.
