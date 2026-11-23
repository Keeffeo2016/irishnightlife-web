# Security hardening v1

Eight audit findings triaged under `issues/`, then implemented in-app and in
`supabase/migrations/security-hardening-v1.sql`.

## Human step required

Run this in the Supabase SQL editor (after `admin-overview.sql` so `private.is_admin` exists):

1. `supabase/migrations/security-hardening-v1.sql`

Then confirm:

- Authenticated users cannot `INSERT` into `venues` directly
- `create_venue_for_owner` still works and promotes `consumer` → `venue_owner`
- A `D6W` eircode succeeds
- Free publish usage rows appear in `venue_free_publish_usage`
