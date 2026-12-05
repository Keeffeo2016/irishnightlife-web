# Flow + security review (2026-11-26)

Chief-of-staff session on branch `feature/cinematic-neon-stage` at HEAD `1ed4f89` (security hardening v1), plus uncommitted auth work.

Sources (cite only; do not edit):

- [Security review](c2c41fb8-efc3-478a-b49a-15392f085078)
- [Flow audit](1f4ab100-4257-47b9-95f9-dc6c3e46bcdc)
- [Auth/billing surface inventory](b5173b6a-a05e-49a9-acbf-80849d9fa68a)
- Prior Phase 9: [security.md](../phase9-wiki/security.md), [REPORT.md](../phase9-wiki/REPORT.md)
- Phase 10B: [REPORT.md](../phase10b-wiki/REPORT.md)

## Verdict (dated)

On 2026-11-26:

- **Code paths** for browse, planner, favourites, auth pages/APIs, admin gates, and Stripe handlers were largely wired.
- Auth hardening vs Phase 9 (`aa94049`): H1 / H2 / H4 **closed in code**; C1 / C2 mitigated in repo SQL.
- Claiming **“all work done” / release-ready** was **not** justified: ops (live SQL, key rotation, email templates in Supabase Dashboard), uncommitted auth, Stripe E2E/env, Phase 9 walkthrough blockers.

## Flow matrix (2026-11-26)

| Flow | Status |
|------|--------|
| Anonymous browse | Works in code; live client fetch unverified (Phase 9) |
| Night Planner | Works in code; UI unverified (Phase 9) |
| Signup / confirm / login / logout | Happy path in code; **incomplete** until email templates pasted in Supabase |
| Forgot / reset password | Works if recovery session; templates operational gap; unused `/api/auth/forgot-password` (callback-based) vs page (`/auth/confirm`) |
| Venue owner → dashboard | Works in code; E2E walkthrough still a Phase 9 release blocker |
| Favourites | Works in code |
| Admin | Works in code; depends on live RLS/triggers |
| Stripe / billing | Implemented; **incomplete** without `STRIPE_*` + E2E; still listed under TODO Later |
| Auth redirects | `safeNextPath` sound; encoded-slash edge case noted in security review |

## Critical actions taken / required

| Date | Action | Status |
|------|--------|--------|
| 2026-11-26 | Redacted committed service-role JWT from `docs/phase10b-wiki/REPORT.md` | Done in working tree; **commit + history scrub still needed** |
| 2026-11-26 / 2026-12-05 | Rotate Supabase service-role key in Dashboard + Vercel envs | **Rotated in local + Vercel** (user); production still on old deploy until unpause/redeploy |
| 2026-11-26 | Apply live SQL (`admin-overview` + hardening); run `live-database-check.sql` | User reported live SQL applied |
| 2026-12-05 | Live check §13 (venue verification counts) | **Partial** — screenshot: `is_verified=true`, `venue_count=1` only (no unverified row) |
| 2026-12-05 | Live check §2 (venues policies) | **Pass (post-hardening)** — 5 policies match admin-overview + update; INSERT policy absent as intended by `security-hardening-v1.sql` (RPC path). Verification script still lists old INSERT expectation — stale |
| 2026-12-05 | Live check §3 (events policies) | **Pass** — all 6 expected policies present; plus `Admins can update events` from admin-dashboard-ops. Public SELECT gated on published + verified venue (C2) |
| 2026-12-05 | Live check §4 (users policies) | **Pass** — all 3 expected + `Admins can update users` (admin-dashboard-ops). Role escalation still depends on §5 `protect_user_role` |
| 2026-12-05 | Live check §5 (protection triggers) | **Pass** — `protect_user_role` (users, BEFORE UPDATE) and `protect_venue_verification` (venues, BEFORE UPDATE) both call `private.*`. Strong evidence C1 mitigations are live |
| 2026-12-05 | Live check §6 (trigger enabled) | **Pass** — `on_auth_user_created`, `protect_user_role`, `protect_venue_verification` all `enabled` |
| 2026-12-05 | Live check §7 (functions) | **Pass with notes** — `is_admin` + `handle_new_user` are DEFINER; `protect_*` are INVOKER (matches `admin-overview.sql` / hardening — check script wrongly expects DEFINER). `create_venue_for_owner` **not covered** by §7 query — still need a spot check |
| 2026-12-05 | Live check §8 (function privileges) | **Pass** — `is_admin` / `protect_*`: authenticated+service_role EXECUTE true, anon false |
| 2026-12-05 | Live check §1 (RLS) | **Pass** — all 9 listed public tables `rls_enabled=true` (incl. event_clicks, page_views) |
| 2026-12-05 | Spot check `create_venue_for_owner` | **Pass** — `private` + `public` both DEFINER |
| 2026-11-26 | Paste `supabase/email-templates/*` into Supabase Auth email templates | **Done (user, 2026-12-05)** — confirm + reset + URL config |
| 2026-12-05 | Smoke-test new confirm/reset email (`token_hash` link) | Recommended before release |
| 2026-12-05 | Commit auth + templates + JWT redaction | Done as `267da0a` on `feature/cinematic-neon-stage` (local; not pushed) |

## Phase 9 IDs as of 2026-11-26 review

| ID | Code status | Ops status |
|----|-------------|------------|
| C1 / C2 | Mitigated in repo SQL | **Closed on live DB** (2026-12-05): §1 RLS, §2–4 policies, §5–6 triggers, public verified gates |
| C3 | Fallbacks removed from auth paths | Key rotated in local + Vercel; live traffic still old until redeploy |
| H1 / H2 | Fixed in code | Closed |
| H3 | Seed process risk | Open (do not seed prod) |
| H4 | Fixed via `create_venue_for_owner` RPC | **Closed on live DB** — private+public DEFINER present (2026-12-05) |

## High findings still open (code)

1. ~~`publicOrigin` host trust~~ — **Fixed 2026-12-05** by [Auth harden](06894db0-6ccf-4095-a62e-15daa1a3ea41): `getAuthRedirectOrigin()` in `src/lib/auth/site-url.ts` uses `NEXT_PUBLIC_APP_URL` only in prod.
2. ~~Dead forgot-password API~~ — **Removed 2026-12-05** (same agent); UI remains client-side via `/auth/confirm`.
3. Ensure production Vercel has `NEXT_PUBLIC_APP_URL` set to the canonical origin before redeploy.

## Surface inventory pointer

On 2026-11-26, inventory listed: 7 auth app routes + callback; 5 `/api/auth/*` handlers; middleware gates for `/dashboard*` and `/admin*`; Stripe under `billing*`, webhook, publish; migrations including `security-hardening-v1.sql`, `admin-dashboard-ops.sql`, `create-venue-for-owner.sql`, `venue-billing.sql`; email templates **manual dashboard paste only**.

## Suggested schedules

- After each auth/SQL change: paste-test one confirm + one reset email on a non-prod project.
- Weekly wiki lint of Phase 9 / this page vs live DB check results.

Related: [quality-gate.md](./quality-gate.md), [ui-redesign-goal.md](./ui-redesign-goal.md).
