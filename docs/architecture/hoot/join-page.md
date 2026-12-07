---
doc: hoot/join-page
description: Invite-link join page (resolve, sign in, redeem)
owns:
  - app/join/[code]/page.tsx
related: [shared-ui/entry-chrome, shell/auth-client, hoot/enrollment-proxies]
last_verified: 2026-12-06
stub: false
---

# Join page (`app/join/[code]/page.tsx`)

Invite-link landing page (`"use client"`) at `/join/[code]`.

## Interface
Default `JoinPage()` — reads `code` from `useParams`.

## Data flow
On mount: (a) restore the stored session via `ensureActiveSession`; (b) GET
`/api/invite-links/resolve/{code}` (**unauthenticated**) → `{search_space_id,
course_name, role}`. If not signed in, `AuthBrand` + `SignInForm` render with a
`.t-h2` "Join {course_name}" heading and a lead note. Once a session **and** a
resolved link both exist, an effect auto-POSTs
`/api/invite-links/redeem/{code}` with the `Bearer` token (behind
`<BootScreen label="Enrolling you in {course}…">`); on `success:true` it shows
"You're in!" / "Redirecting to Hoot…" then `router.push('/')` after ~1.5s.
Loading is `<BootScreen label="Checking your invite…">`. Every other state
(missing auth config, invalid invite, redeem error, success) uses the same
`.entry` column: `AuthBrand` plus a heading or a danger `.notice`
(`role="alert"`). An invalid invite also offers a `next/link` "Go to sign in".

## Invariants & gotchas
- **resolve is public, redeem is authenticated** — the resolve call runs before
  sign-in so the course name can be shown.
- Backend errors render via the response `detail` field. Redeem does not
  auto-retry.

## Related
- [entry-chrome.md](../shared-ui/entry-chrome.md),
  [auth-client.md](../shell/auth-client.md),
  [enrollment-proxies.md](enrollment-proxies.md).
