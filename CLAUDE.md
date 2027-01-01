# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev              # Start dev server at localhost:3000
pnpm build            # Production build (Vite)
pnpm lint             # ESLint
pnpm format           # Prettier write
pnpm format:check     # Prettier check (used in CI)
pnpm typecheck        # tsc --noEmit
pnpm test             # Vitest (single run)
pnpm test:watch       # Vitest (watch mode)
pnpm test:coverage    # Vitest with coverage report
pnpm test:arch        # Architecture tests: FSD layer, slice, segment and cycle rules (ADR 0012)
```

Run a single test file:

```bash
pnpm test src/shared/lib/format-text/__tests__/format-text.test.ts
```

CI runs `format:check → lint → test:arch`, `typecheck` in parallel, then `build`. All must pass before merge. `pnpm test` is not run in CI, so run it locally.

The pre-commit hook (Husky + lint-staged) runs ESLint and Prettier automatically on staged files. The pre-push hook runs `pnpm format:check` and `pnpm typecheck` on the full repo. **Do not bypass hooks with `--no-verify`.**

## Environment

Copy `.env.example` to `.env.local`. `.env.example` documents the required variables:

```
NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN=     # Required — map tiles won't load without this
NEXT_PUBLIC_RW_API_URL=              # Defaults to https://api.resourcewatch.org
NEXT_PUBLIC_LANDING_PAGE_VERSION=    # "closed" | "limited" | "public"
NEXT_PUBLIC_ENABLE_DEBUG_TOOLS=      # Set to true to enable /chart-debug
```

Env vars keep the `NEXT_PUBLIC_` prefix: Vite only exposes variables matching `envPrefix` in `vite.config.ts`, and reads them via `import.meta.env`. `.env.example` also lists optional overrides, e.g. `NEXT_PUBLIC_API_HOST` for the backend URL (defaults to `https://api.staging.globalnaturewatch.org` in `src/shared/config/api.ts`), useful when running the backend locally.

## Chart Debug Page

`/chart-debug` renders all chart/table widget fixtures with fake data. Use it to QA chart rendering, axis labels, tooltips, export, fullscreen, and the provenance drawer without needing the AI backend. Requires `NEXT_PUBLIC_ENABLE_DEBUG_TOOLS=true`.

## Architecture

### Code structure (Feature-Sliced Design)

The code is moving from the legacy `app/` tree into Feature-Sliced Design (FSD) layers under `src/` (Jira epic PZB-1698, one task per step). The rules are in [ADR 0012](docs/architecture/decisions/0012-fsd-layer-and-same-layer-rules.md) and `tests/architecture/README.md`; each layer's `README.md` lists what it holds.

- Layers, low to high: `src/shared`, `src/entities`, `src/features`, `src/widgets`, `src/pages`, `src/app`. A file never imports a higher layer.
- Entities, features, widgets and pages are split into slices (`src/features/<slice>/`), each with an `index.ts` public API. A slice imports another slice only through that `index.ts`. An entity imports a sibling entity at runtime only through the sibling's `@x/<consumer>.ts`; for types it uses `import type` from the sibling's `index.ts`. No import cycles, between slices or between files.
- Segments in a slice: `model` imports only `model`; `lib` imports `model`; `api` imports `model` and `lib`; `ui` imports all three (`hooks` counts as `ui`). `model` holds types, ports and zustand stores. `model` and `lib` import no React, router, map, Chakra, TanStack or HTTP code, nothing from `@/app/store/*` or `@/src/shared/config/api`, and call no `fetch`. A store's network call goes in the slice's `api` as a function that writes with `setState`.
- `src/shared` has no slices and no root barrel. Import each module by its own path (`@/src/shared/lib/<module>`), so the prerendered pages load only what they use. Shared never imports a slice: when it needs slice behaviour, the slice registers it (as with `registerQueryErrorHandler`).
- Where new code goes: a business noun's types, stores, helpers and queries in its entity; a user action in a feature; a generic helper or UI primitive in `src/shared` (add it to `src/shared/README.md`). When the code's family still lives in legacy `app/` (for example a dataset's text beside `app/constants/datasets.ts`, an app-wide store, a chat-tool handler), put it in the family's planned home (the target of its PZB-1698 ticket) if it can live there without importing `app/`. Otherwise put it beside its family in `app/`, move generic helpers to `src/shared`, and name in the PR body the ticket that will move it.
- File names under `src/`: modules are kebab-case (`src/shared/lib/format-text/format-text.ts`, `src/entities/insight/model/insight-widget.ts`); React component files stay PascalCase.
- `pnpm test:arch` checks these rules (CI runs it). Today's violations are listed in `tests/architecture/fsd-allowlist.ts`, each tagged with the ticket that removes it (`TODO(fsd) PZB-17xx`). The test fails on a violation that is not listed and on a listed one that no longer fires. When an allow-listed cycle changes, its member list must change to match: say so in the PR body. The test does not check imports from `src/` into the legacy `app/` tree (until PZB-1713) or type-only imports, so check those by hand. A slice that must read app state does it through one adapter file, as `src/features/onboarding/api/app-adapter.ts` does (checked by `tests/architecture/onboarding-seam.test.ts`).
- To move a file: `git mv` it with its `__tests__/`, leave no re-export shim at the old path, and rewrite every import, `vi.mock`, `vi.importActual` and dynamic `import()` string (`rg` the old path). In the same PR, update `tests/architecture/dependency-cruiser.config.ts` if a rule names the old path, the layer `README.md`, `CLAUDE.md` and `AGENTS.md`. A move changes no behaviour; name any deviation from the ticket in the PR body.

### Routing

Vite + React Router v7 (data mode). `src/app/routes.tsx` holds the route table (each page under `app/` is a lazy route) and `src/app/main.tsx` mounts it. `src/shared/lib/router` is the only routing API (`Link`, `useRouter`, `useSearchParams`, `usePathname`, `useParams`, with Next-style signatures); importing `react-router` directly anywhere else is a lint error.

`/` and `/amazonia` are prerendered to static HTML at build time (`src/app/entry-server.tsx` + `scripts/prerender.mjs`) and hydrated in the browser; every other route gets the empty shell (`dist/_spa.html`). Code on those two pages must not touch `window`, `document` or storage while rendering (use effects); `src/app/__tests__/prerender.test.tsx` fails if it does.

### Layout

The app is a single-page layout defined in `app/app/(chat)/layout.tsx` with a 3-column CSS Grid:

```
[ Sidebar (auto) ] [ ChatPanel (384–624px, resizable) ] [ Map (1fr) ]
```

On mobile, the map is full-screen and the chat panel is a draggable bottom sheet (`BottomSheet.tsx`).

### State Management

App-wide state lives in Zustand stores under `app/store/` (PZB-1704 to PZB-1710 move them into `src/`; `authStore` is in `src/entities/session/model/`). A store that one slice owns lives in that slice's `model/` segment, for example `src/features/analysis/model/selection-store.ts`. The app-wide stores:

| Store          | Owns                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `chatStore`    | Messages, loading, thread ID, tool steps, pending trace ID, `dateRange`, `lastSentContext`             |
| `insightStore` | `InsightWidget[]` for the map workspace; cleared on `chatStore.reset()`                                |
| `mapStore`     | MapLibre ref, layers (via `layerManagerSlice`), TerraDraw, flyTo — the AOI + dataset query context     |
| `authStore`    | Auth status, token, prompt usage quota (read from `X-Prompts-Used`/`X-Prompts-Quota` response headers) |
| `sidebarStore` | Sidebar open/closed, thread list                                                                       |
| `promptStore`  | Landing prompt suggestions (English `chat.samplePrompt.*` catalog keys)                                |

**Key pattern:** tool handlers write to stores imperatively via `.getState()` (outside React); components read reactively via hooks. See `pickAoi.ts` as the canonical example.

### API Client

`src/shared/api/api-client.ts` exports `apiFetch(path, init)`, which calls the FastAPI backend directly. The base URL is `NEXT_PUBLIC_API_HOST`. Auth token is stored in `localStorage` under the key `auth_token` and attached as `Authorization: Bearer <token>`.

### Chat Stream Pipeline

`chatStore.sendMessage()` → POST to `/api/chat` → streams NDJSON from FastAPI → `parseLangChainLine()` → `processStreamMessage()` → dispatches to tool handlers.

Each NDJSON line is a `LangChainResponse` with shape `{ node, timestamp, update }` where `update` is a JSON5-encoded `LangChainUpdate`.

`fetchThread(threadId)` replays the same pipeline from `GET /api/threads/:id`, so tool handlers must work identically for both live streaming and historical thread loading.

#### Stream message types

`parseLangChainLine` maps the backend `kwargs.type` field to a `StreamMessage.type`:

| Backend `kwargs.type`                     | `StreamMessage.type`        | Handler                                                                              |
| ----------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------ |
| `"ai"`                                    | `"text"`                    | Adds `type: "assistant"` chat message                                                |
| `"tool"`                                  | `"tool"`                    | Dispatches to per-tool handler; also adds a `ToolStepData` to the reasoning timeline |
| `"human"`                                 | `"human"`                   | Reconstructs user message on thread replay                                           |
| _(standalone `trace_id` update)_          | `"other"` (`name: "trace"`) | Attaches Langfuse trace ID to the last assistant message                             |
| `"tool"` with `kwargs.status === "error"` | `"error"`                   | Adds recoverable warning; agent continues with follow-up                             |

**⚠️ Known footgun:** `StreamMessage.type === "text"` represents assistant messages — not `"assistant"`. This naming is intentionally kept as-is while a rename is in progress (tracked via TODO in `chatStore.ts` and `parse-stream-message.ts`). Do not rename the `"text"` branch until that TODO is resolved.

#### Tool handlers (`app/store/chat-tools/`)

| Tool name (`StreamMessage.name`) | Handler                | Effect                                                                                                            |
| -------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `generate_insights`              | `generateInsightsTool` | Pushes `InsightWidget[]` into `insightStore`; adds static assistant message to chat                               |
| `pick_aoi`                       | `pickAoiTool`          | Fetches geometry via `/api/geometry/:source/:srcId`, registers in `mapStore.geoJsonRegistry`, flies map to bounds |
| `pick_dataset`                   | `pickDatasetTool`      | Creates a `dataset-card` widget; adds the dataset's layer(s) to `mapStore` (replacing any prior dataset layer)    |
| `pull_data`                      | `pullDataTool`         | When it analysed another date range, moves the dataset layer's tiles and dates on the map to it, in place         |

Adding a new tool requires: (1) a handler in `app/store/chat-tools/`, (2) a `dispatch` branch in `processStreamMessage` in `chatStore.ts`, and (3) an entry in `app/lib/tool-display.ts` (active label + error message).

### Insight / Widget Rendering

`generate_insights` writes `InsightWidget[]` into `insightStore` (a dedicated Zustand store) and adds a static `type: "assistant"` message to chat: _"I've created an insight you can view on the map."_ Charts are **not** rendered inline in the chat thread.

`InsightWorkspace` (`app/components/InsightWorkspace.tsx`) is mounted inside `<MapGl>` as an absolute overlay (top-right, `zIndex={400}`). It reads from `insightStore`, shows the most recent insight first, and exposes prev/next navigation with an _"N of M available analyses"_ counter. The card body is delegated entirely to `WidgetMessage` (Chart/Table toggle, fullscreen, CSV download, provenance drawer).

`dataset-card` widgets from `pickDatasetTool` still follow the old path: `type: "widget"` chat message → `MessageBubble → WidgetMessage` inline in chat.

`chatStore.reset()` calls `insightStore.clearInsights()` so the workspace empties when a new thread starts.

### AOI (Area of Interest) Handling

The backend can return either a single `aoi` object or a multi-AOI `aoi_selection: { name, aois[] }`. `pickAoiTool` always normalises to an `AOISelection` before registering geometry in `mapStore.geoJsonRegistry` and adding the area layer(s) to `mapStore.layers`.

- If the AOI already has a `geometry` field, that GeoJSON is used directly (no extra fetch).
- Otherwise, geometry is fetched from `/api/geometry/:source/:srcId`.
- The backend-provided `aoi.bbox` (`[west, south, east, north]`) is used for flyTo, not a Turf-computed bbox, to correctly handle dateline-crossing geometries.
- `"all countries in the world"` triggers a special global vector tile layer instead of fetching per-country GeoJSON.

### Map Overlays

`Map.tsx` has `position="relative"`. React-map-gl renders all non-MapLibre React children as DOM overlays inside the map container. The legend button and privacy links use this pattern (`position="absolute"` children of `<MapGl>`).

### Context Sent to Backend

When sending a message, `chatStore.sendMessage()` derives the active context from the visible `mapStore.layers` + `chatStore.dateRange` (via `deriveContext` in `app/utils/messageContext.ts`) and includes a `ui_context` object in the POST body only if non-empty:

```ts
ui_context.aoi_selected; // first AOI of the first visible area layer: name, gadm_id, src_id, subtype, source
ui_context.dataset_selected; // Full DatasetInfo for the active dataset layer
ui_context.daterange_selected; // { start_date, end_date } as "yyyy-MM-dd"
```

`/api/chat` is **non-idempotent** — each `ui_context` slot appends a synthetic "User selected …" message and overwrites checkpointed agent state — so the client sends **only the slots that changed** since the last send. `chatStore.lastSentContext` tracks the per-slot identity (aoi / dataset / daterange) last sent on the thread; `diffUiContext` drops unchanged slots. The agent's own `pick_aoi`/`pick_dataset` picks are folded into `lastSentContext` (so they are never echoed back), and `fetchThread` seeds it from the rehydrated layers so the first message on a loaded thread doesn't re-announce existing context.

Each user message also carries a read-only `context: MessageContext` snapshot (the **full** active context at send time, not the delta) rendered as static chips under the message by `MessageBubble`.

### Timeout Behaviour

The client aborts the fetch after 310 seconds (5 min 10 sec) — slightly longer than the server-side timeout — so server-emitted timeout errors arrive before the client cancels the connection.

### Testing Conventions

- Test files live in `__tests__/` subdirectories next to the code they test.
- Environment is `node` (no DOM/jsdom). Zustand stores are fully testable via `.getState()` directly — no React needed.
- Zustand stores are module-level singletons. When testing stores, call their reset/clear action in `beforeEach` to prevent state bleeding between tests.
- The `@/` path alias is configured in `vitest.config.ts` to match `tsconfig.json`.

### PR Titles

A PR title links the work to Jira; it is not a commit message. Start it with the ticket key:
`PZB-1234: <summary>`. For several tickets use `PZB-1234, PZB-1240: <summary>`;
for work with no ticket use `NO-TICKET: <summary>`. A CI check fails the PR otherwise.
The Commit Convention below applies to commits only. When squash-merging a PR with several
commits, replace the pre-filled commit message in the squash-merge dialog (not the PR title)
with a Conventional Commits message.

### Commit Convention

Conventional commits: `feat(scope):`, `fix(scope):`, `chore(scope):`, etc. Scope is the affected module or feature area (e.g. `feat(map):`, `fix(chart-widget):`).

- Avoid microcommits. Batch small related changes into a single reviewable commit.
- Group changes by scope: one commit per coherent unit of related function, not per file or per edit.
- Commit when a unit of work is complete and self-consistent (tests pass, no half-finished refactors).
- Keep each commit independently reviewable: a reader should understand the what and why from the diff alone.
- Write messages as a concise imperative summary line, plus a body explaining intent when the change is non-obvious.
- Never mix unrelated concerns (a feature, a refactor, and a formatting sweep go in separate commits).
