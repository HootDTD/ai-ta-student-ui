---
doc: shared-ui/entry-chrome
description: Boot screen, entry wordmark and the sign-in form shared by the home and join pages
owns:
  - components/AuthBrand.tsx
  - components/BootScreen.tsx
  - components/hoot/SignInForm.tsx
  - app/styles/auth.css
related: [hoot/chat-home-page, hoot/join-page, shared-ui/owl, shared-ui/ui-primitives]
last_verified: 2026-12-06
stub: false
---

# Entry chrome

`OwlVideo` and `public/thinking.mp4` are deleted; the mascot is now the sprite
owl (`shared-ui/owl`).

## Interface
- **`BootScreen({ label? })`** (default export) — a full-page `.boot` root
  (`aria-busy`, centred on `--bg`, fade-in) with `<Owl pose="flying"
  size="md">`, the "Hoot" wordmark, and either a `.t-label` `role="status"`
  label or an sr-only "Loading…". It is its own page root: callers must not wrap
  it. For the first 600 ms (`BOOT_GRACE_MS`) it shows only the page colour
  (still `aria-busy` + status), so a fast auth check never flashes it.
- **`AuthBrand({ subtitle? })`** (default export) — `.entry__brand`: "Hoot"
  wordmark plus a `.t-label` subtitle (default "AI Teaching Assistant"). No owl.
- **`SignInForm(props)`** (default export, `components/hoot/`) —
  presentation-only `<form class="entry__form">`. Props: `email`, `password`,
  `onEmailChange`, `onPasswordChange`, `onSubmit`, `onSignUp`, `loading`,
  `error`, `notice`, optional `heading` (join page title) and `footer` nodes.
  Errors are a danger `.notice` with `role="alert"`, success notices
  `role="status"`. Email/password `.field`s keep `autoComplete`
  `email`/`current-password`. The submit `.btn--block` reads "Signing in…"
  while loading, with the `peek` owl resting on its top edge
  (`.entry__peek`); "New here? Create an account" is a `.link--ui` button
  calling `onSignUp` ("Working…" while loading).

## auth.css
`.boot*` and `.entry*` (centred entry column, brand, form, peek owl placement,
64px top padding below 680px). Components layer.

## Invariants & gotchas
- All auth state and handlers live in the pages (`app/page.tsx`,
  `app/join/[code]/page.tsx`); these components are stateless.
- `.entry__submit` leaves 56px above the button so the 46px peek owl clears the
  password field.
