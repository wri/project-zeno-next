# tests/architecture

The architecture **fitness function** — see [ADR 0010](../../docs/architecture/decisions/0010-c4-adrs-and-a-fitness-function.md). A test _of the structure_, not of a module, which is why it lives here rather than colocated.

- `dependency-cruiser.config.ts` — the rule factories: segment direction per slice (`forbiddenFor`, `forbiddenForEntity`), layer direction (`forbiddenLayerDirection`) and same-layer imports (`forbiddenSameLayer`).
- `fsd-check.ts` — the one shared helper: runs `cruise()`, finds cycles, and matches violations against the allow-list.
- `fsd-allowlist.ts` — data only: today's violations, each tagged with the migration ticket that removes it (`TODO(fsd)`). Tests fail on new violations _and_ on stale entries, so it only shrinks. See [ADR 0012](../../docs/architecture/decisions/0012-fsd-layer-and-same-layer-rules.md).
- `architecture.test.ts` — per-slice segment rules for every slice in features, entities, widgets and pages, plus a source scan for global `fetch`/`XMLHttpRequest` (which the import graph can't see).
- `layers.test.ts`, `same-layer.test.ts`, `cycles.test.ts` — layer direction, same-layer imports and import cycles (slice-level and file-level). Each test file runs on its own and imports no other test.
- `tour-contract.test.ts` — the onboarding tour's contract with the UI it points at, checked statically (TypeScript AST, no components imported): each `TOUR_ANCHORS` id is set where `ANCHOR_HOMES` says and used by a step; step targets go through `anchorTarget`; a `tourAnchorId` prop is forwarded; the catalogue row the tour switches on is listed by default; every label constant the tour copy imports (from `src/shared/config/ui-labels` or a shared UI module) is still rendered by its component, and the copy never repeats it as text; the onboarding slice is in no import cycle. When it fails because you moved an anchor or renamed a label, check the tour step it names, then update the table or the constant.
- `onboarding-seam.test.ts` — the onboarding slice reaches the app through one file: only `src/features/onboarding/api/app-adapter.ts` imports `@/app/*` or another feature (imports, type imports, re-exports and `import()`, read from the TypeScript AST), and the adapter imports no React. ADR 0012 does not guard imports from `src/` into the legacy `app/` tree, so this is what keeps the tour's coupling to app stores in one place. When it fails, add a narrow export to the adapter and import that.

Run with `pnpm test:arch` (also runs in CI). dependency-cruiser reads compiled output, so the layer, same-layer and cycle tests do not see type-only imports (`import type`); `onboarding-seam.test.ts` parses the TypeScript AST for that reason.

Segment direction within the slice, imports point "down": `model → ∅` (pure core: types, ports, orchestrator, store); `lib → model`; `api → model + lib`; `ui → model + api + lib` (and `api` never imports `ui`). `model` and `lib` import no React/router/map/HTTP/app-store (`zustand` is allowed in `model` for stores). Across slices, import only through the public API (`index.ts`); across layers, the FSD order holds: `shared < entities < features < widgets < pages < app` (a lower layer never imports a higher one).

Same-layer rule: slices on one layer import each other only through the target's `index.ts` (entities: its `@x/<consumer>.ts`). `src/shared` is one unit; its files may import each other.

**To see it fail:** add `import { useState } from "react"` (or an `@/app/store/*` import) to any file under `model/`, or make a feature import `src/widgets/...`, and run `pnpm test:arch`.

**Maintainer gotchas:** `cruise()` ignores the ruleSet unless `validate: true` (set in the config), and serializes its result to a JSON string (the test parses it back).
