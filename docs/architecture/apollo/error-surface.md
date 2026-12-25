---
doc: apollo/error-surface
description: ApolloErrorSurface error-code to copy mapping rendered as a danger notice
owns:
  - components/apollo/ApolloErrorSurface.tsx
related: [apollo/api-client, apollo/ladder]
last_verified: 2026-12-24
stub: false
---

# ApolloErrorSurface

Error-code → human-copy renderer — the concrete implementation of the
"NO FALLBACKS" contract.

## Interface
default `ApolloErrorSurface({error: ApolloApiError|Error|null, onDismiss?,
compact?, unsent?})`. Renders nothing for `null`; otherwise a
`motion.div.notice.fold.apollo-error` with `role="alert"` and
`data-tone="danger"` that folds in/out (height + opacity; opacity only under
reduced motion), a `.notice__title`, the detail sentence, and a `.link--ui`
"Dismiss" when `onDismiss` is given.

`compact` (the teaching session) renders the same copy as one small line,
`.apollo-error-line` (`role="alert"`, opacity fade only): the title in
`<strong>` then the detail, with an `X` `.icon-btn` "Dismiss". The generic
"Something went wrong" title is dropped when a detail sentence exists.

## Data flow
Maps seven `ApolloApiError.errorCode` values (`parser_could_not_extract`,
`filter_rejected`, `malformed_equation`, `no_matching_concept`,
`pool_exhausted`, `session_frozen`, `problem_not_found`) to an explicit title + a detail sentence
interpolating `err.extra` (e.g. `parser_could_not_extract` quotes
`extra.utterance`; `malformed_equation` quotes `extra.symbolic` /
`extra.entry_id` / `extra.parse_error`; `pool_exhausted` quotes
`extra.difficulty` / `extra.concept_cluster_id`). Stage codes take their title
and detail from `stageErrorTitle` / `stageErrorDetail`
([ladder.md](ladder.md)) before the switch. For `malformed_equation` the
interpolated machine strings are wrapped in `<code>` (markup only; the copy
is unchanged). `transportDetail(error, unsent)` (`stageErrors.ts`) runs first: a `TypeError`
(a fetch that never connected) and an `unknown` 5xx get a fixed sentence, with
a "still in the box" variant when `unsent`. The tutor chat and the Exam set it
for their own failed send; Teach Apollo does not, because it clears the box
when it sends. Any other non-`ApolloApiError` gets a generic title + `err.message`;
any code without a case falls to the generic "Something went wrong".

## Invariants & gotchas
- The copy mapping is product copy: keep it verbatim when restyling.
- Keep the handled `errorCode` set in sync with `apollo/api-client.md`'s
  `ApolloErrorCode` union; a newly-added code renders generic copy until a
  case is added.
- Consumed by `ApolloPageClient` (full notice on a failed load; `compact`
  over the report), `ApolloChat` (`compact`, floating above the dock),
  `ProgressClient`, `ApolloBrowse`. Never replace it with a generic toast.
- The compact line is out of flow by design (owner request: errors must be
  small and must not move the composer). Do not put it back in the layout.

## Related
- [api-client.md](api-client.md), `shared-ui/ui-primitives` (`.notice`).
