---
doc: shared-ui/owl
description: Sprite owl mascot with poses, flight between perches and the dark-theme ink filter
owns:
  - components/owl/Owl.tsx
  - components/owl/OwlFilterDefs.tsx
  - components/owl/owlFrames.ts
  - app/styles/owl.css
related: [shell/layout-and-design-system, shared-ui/wait-line, shared-ui/entry-chrome, apollo/report-panel]
last_verified: 2026-12-06
stub: false
---

# Owl mascot

Replaces the old `OwlVideo` (`public/thinking.mp4`), which is deleted.

## Interface
- **`Owl({ pose, size, flight?, className? })`** — `motion.span.owl`
  (`aria-hidden`, `data-pose`, `data-size`) holding `next/image` sprites from
  `public/owl/{pose}.png` (`unoptimized`). `size` ∈ `xs|sm|md|lg` →
  `--owl-size` 28/44/64/96px; each frame's rendered height is
  `--owl-size × scale`.
  - `pose: "flying"` renders the four `flightFrames` (glide, fly, soar, flap)
    stacked and cycled by the `owl-cycle` CSS keyframes (`--owl-cycle` 1280 ms linear, the site's glide→fly→soar→flap order, frames crossfading, all centred in a box reserved at 1.06×size wide so pose changes never shift layout), plus a
    hidden `owl__reduced` hover frame.
  - `flight="turn" | "report"` opts into a shared `layoutId="owl"` so the single
    owl flies between perches (wait row → turn row → report). Only active while
    the nearest `.main` is ≥940px wide (ResizeObserver) and motion is not
    reduced. Linear tween, `DUR.page` (turn) or .48 s (report); during the
    layout animation the pose shows `flying`, then `land` for `OWL_FRAME_MS`.
    `wide` is seeded from a module-level last-measured value so a freshly mounted owl (dock grading row,
    report head) carries `layoutId` on its first render; otherwise the hand-off cut instead of flying.
- **`owlFrames`** — pose → `[width, height, opticalScale]` for stand, wave,
  wave2, perch, peek, sleep, glide, fly, soar, flap, land, hover.
  `OwlPose = keyof owlFrames | "flying"`, `OwlSize`, `flightFrames`.
- **`OwlFilterDefs()`** — mounted once in `app/layout.tsx`. A zero-size SVG
  with filter `#owl-ink-dark` (linear `feComponentTransfer` mapping black ink to
  ivory and ivory to near-black, alpha preserved) and a style rule applying it
  to `.owl img` under `html.dark:not([data-owl="plate"])`.

## owl.css
Sizes, `.turn__owl` placement (in the row label below 940px container width —
<680px it follows the label word, 12px clear, centred on its line — and
hanging in the left margin at ≥940px), the flying cycle, the opt-in
`html.dark[data-owl=plate]` bookplate (no filter, ivory plate), and the
reduced-motion rule that hides the cycle and shows the still hover frame.

## Invariants & gotchas
- One owl per view carries `flight`; two mounted `layoutId="owl"` elements
  would fight. Static owls (welcome `wave2`, empty `sleep`, sign-in `peek`,
  boot `flying`) omit `flight`.
- The pose never encodes a grade.
- Reduced motion: no flight, and `flying` shows the still `hover` frame.
- Sprites in `public/owl/` are described, not code-owned; adding a pose means a
  PNG plus an `owlFrames` entry with its intrinsic size.

## Related
`shared-ui/wait-line` (flying owl in every wait row), `shared-ui/entry-chrome`.
