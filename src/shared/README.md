# src/shared

FSD **shared** layer — reusable, business-agnostic building blocks usable by every layer above.

- `lib/feature-flags/` — hidden-feature gate (`isFeatureEnabled`, `useFeatureFlag`); opt in via the
  `?ff=` URL param, e.g. `?ff=analysis`. Import from `@/src/shared/lib/feature-flags`.
- `lib/use-debounced/` — `useDebounced` (a value once it has stopped changing) and `useSettledValue`
  (the same, plus a setter that settles a value at once). Import from `@/src/shared/lib/use-debounced`.
- `lib/i18n/` — the UI localisation layer: react-i18next with ICU catalogs bundled from `messages/`
  (`en.json` is the source; keys are flat and location-based, e.g. `chat.input.send`), `resolveLocale`
  (the display language; the order is documented on the function), `useLocale`, and the browser
  helpers `applyLocale` / `rememberLocale` / `followPreferredLocale`. `activeLocale` is the language on show
  for code outside React, such as the formatters below. Import from `@/src/shared/lib/i18n`.
- `lib/units/` — `mgToMt`, converting the LGMS backend's megagram (metric ton) flux fields to the
  megatonnes the curated charts display. Import from `@/src/shared/lib/units`.
- `lib/year-column/` — `isYearColumn`, true for a column of years, whose values print with no separators.
  Import from `@/src/shared/lib/year-column`.
- `lib/chart-ticks/` — `niceStep`, `niceTicks`, `formatTick`, round-number y-axis ticks for the
  curated LGMS charts. Import from `@/src/shared/lib/chart-ticks`.
- `lib/number-format/` — `formatNumber`, a number as the language on show writes it; `formatSigned`, the
  design's always-signed, two-significant-digit format shared by the net-flux and flux-tree charts; and, in
  English only for the admin pages, `formatCount` ("1,400") and `countLabel` ("1 user", "1,400 users").
  Import from `@/src/shared/lib/number-format`.
- `lib/flux-tooltip/` — the hover-tooltip model (`FluxTooltipRow`/`Total`/`Model`)
  the net-flux and flux-tree chart models build for `ui/FluxTooltip`. Also `FluxMeasure`, their
  gross/net choice. Import from
  `@/src/shared/lib/flux-tooltip`.
- `lib/tour-anchors/` — `TOUR_ANCHORS`, `tourAnchor(id)` and the `TourAnchorId` type, the `data-tour` ids
  components put on elements a guided tour can spotlight. `tests/architecture/tour-contract.test.ts` pins
  where each one is set. Import from `@/src/shared/lib/tour-anchors`.
- `lib/paint/` — `isPaintReference`, true for an SVG `url(#…)` paint reference as opposed to a CSS colour.
  Import from `@/src/shared/lib/paint`.
- `lib/iso-date/` — `shiftIsoDate`, `todayIso`, `daysBetweenIso`, `weekStartIso` (the Monday): timezone-free
  day arithmetic on ISO `YYYY-MM-DD` strings, and `utcInstant` (a backend timestamp with no zone, read as UTC), shared by the dashboards alerts widget, the trace-analytics date
  presets and the Active Subscriptions page. Import from
  `@/src/shared/lib/iso-date`.
- `lib/format-date/` — `formatDate`, `formatDateSpan`, `formatMonth` and `formatTimeAgo` (calendar dates,
  spans, months and "3 days ago" in any UI locale) and
  `formatLoadedAt` ("2:41 PM", or "Nov 22, 2:41 PM" on another day: when a list loaded). Import from
  `@/src/shared/lib/format-date`.
- `lib/data-table/` — the logic of a table paged and sorted in the browser: `pageOf` with `PAGE_SIZES`,
  `nextSort` with the `Sort<K>` type, and the `Option` type of a filter choice. Import from
  `@/src/shared/lib/data-table`.
- `lib/csv/` — `rowsToCsv` (rows to a CSV string) and `downloadCsv` (save it through the browser), shared
  by the chart card's and the alerts widget's downloads. Import from `@/src/shared/lib/csv`.
- `lib/download/` — `saveUrl`, saving the file at a URL through the browser (an anchor click), used by
  `downloadCsv` and the alerts widget's alert locations download. Import from `@/src/shared/lib/download`.
- `lib/wait/` — `wait(ms, signal?)`, an abortable timer that rejects with an `AbortError`, used by the
  analysis `SystemClock` and the alert locations export's polling. Import from `@/src/shared/lib/wait`.
- `lib/browser-family/` — `browserFamily(userAgent)`: Chrome, Edge, Safari or other, for help text that
  names browser settings (the voice input's microphone access steps). Import from
  `@/src/shared/lib/browser-family/browser-family`.
- `lib/router/` — the only routing API (`Link`, `useRouter`, `useSearchParams`, `usePathname`, `useParams`),
  a Next-style facade over react-router. Import from `@/src/shared/lib/router`; direct `react-router`
  imports are lint errors outside it and `src/app/{main,routes,entry-server}.tsx` (`eslint.config.mjs`).
- `api/api-client.ts` — the backend transport: `apiFetch`, `getAuthHeaders`, and the `auth_token` helpers (`getToken`/`setToken`/`clearToken`). Import from `@/src/shared/api/api-client`.
- `config/` — env-derived backend URLs (`api.ts`, `API_CONFIG`) and static config: `terms.ts`, `urls.ts`, `preview-content.ts`, `system-banner.ts`, and `ui-labels.ts` (the English-only control and panel labels the onboarding tour names; one owner, so a rename reaches the component and the tour). Import each from `@/src/shared/config/<name>`.
- `lib/analytics/` — `track-event.ts` (generic event tracking) and `ortto.ts` (Ortto profile submit). Import from `@/src/shared/lib/analytics/<name>`.
- `lib/ndjson/` — `readDataStream`, the generic NDJSON stream reader. Import from `@/src/shared/lib/ndjson/read-data-stream`.
- `ui/Pill.tsx` — the "Label: value ▾" dropdown pill: the mono-labelled DETAIL/MEASURE pills of the
  net-flux and flux-tree curated charts (`variant="mono"`, the default) and the text-labelled
  Confidence/Intersects filters of the alerts widget (`variant="text"`). Typed on the option value.
  Import from `@/src/shared/ui/Pill`.
- `ui/InfoTooltip.tsx` — the info icon + dark tooltip used by the curated chart titles and the
  pills, with `InfoTitle` / `InfoDefinition` for laying out its body. Import from
  `@/src/shared/ui/InfoTooltip`.
- `ui/MeasurePill.tsx` — the Gross/Net MEASURE pill, with its tooltip, of the net-flux and flux-tree
  charts. Import from `@/src/shared/ui/MeasurePill`.
- `ui/FluxChartInfo.tsx` — the "About this chart" tooltip beside the title of the same two charts.
  Import from `@/src/shared/ui/FluxChartInfo`.
- `ui/FluxTooltip.tsx` — the dark hover-tooltip panel (heading, swatched rows, bold net total) shared
  by the net-flux and flux-tree charts; each chart supplies a `lib/flux-tooltip` model. Import from
  `@/src/shared/ui/FluxTooltip`.
- `ui/LayerInfoButton.tsx` — a map legend info button with the "Layer information" text popover it
  opens, for imagery without metadata; a dataset or boundary layer row opens the dataset info modal
  instead (`app/components/legend/LegendInfoButton`). `label` names the button. Import from
  `@/src/shared/ui/LayerInfoButton`.
- `ui/Swatch.tsx` — the legend/tooltip colour swatch shared by the net-flux and flux-tree charts; renders
  SVG hatch-pattern fills too. Import from `@/src/shared/ui/Swatch`.
- `ui/entity-card/` — `EntityCard`, the compact row behind every card in the app (chat, catalogue
  panels, picker): thumbnail, optional kind or verification eyebrow, title, meta, badge, actions, (i)
  and a `static` / `toggle` / `link` interaction. With `ENTITY_KINDS` (label, colour, glyph per kind),
  `KIND_INFO_LABEL` (the (i) label per kind), `toggleAriaLabel` (the switch's accessible name, which
  analytics keys on). Import
  from `@/src/shared/ui/entity-card`.
- `lib/notify/error-handler.ts` — `showError`, `showApiError`, `showServiceUnavailableError` and the `useErrorHandler` hook: error toasts any layer can raise. Import from `@/src/shared/lib/notify/error-handler`.
- `api/response-error.ts` — `responseError(res)`, the `Error` for a failed request, with the server's `detail` (or `error`) when it sent one. Import from `@/src/shared/api/response-error`.
- `api/query-client.ts` — the app's React Query `queryClient`, plus `registerQueryErrorHandler(queryKey0, fn)`: a slice registers the toast for its own query key at module load, so the client imports no slice. Import from `@/src/shared/api/query-client`.
- `ui/language-menu/` — what the header's display-language menu and the dictation language picker share: `LanguageRowLabel` (own name, "Preferred" badge, English name beneath, selected tint) and `menu-tokens.ts` (the menus' text, border and selected-row colours and drop shadow). Import from `@/src/shared/ui/language-menu/<name>`.
- `ui/toaster.tsx` — the Chakra toaster and `toaster.create`. `ui/tooltip.tsx` is the app tooltip; pass `variant="dark"` for the dark style.
- `ui/theme/` — the Chakra system (`index.tsx`, default export), `globalCss.tsx` and `popup.css`. Import from `@/src/shared/ui/theme`.
- `ui/data-table/` — the parts of an admin list page: `ListStatusBar` ("12 of 340 users", Clear filters, Loaded at, Refresh), `FilterSelect` (a labelled single-choice filter), `SortHeader` (a sortable column header), `TablePager` (rows per page, Previous, Next) and `EmptyState` (a bordered "nothing to show" message with an optional Clear filters button). Import from `@/src/shared/ui/data-table`.
- `ui/legend-primitives/` — `ColorBar`, `OpacityControl`, `makeColorRamp` and the `SymbolColor`/`SymbolColorValue` types they share with the legends.
- `ui/` also holds generic presentational components with no business dependencies: `ParamChip`, `carousel`, `AIProviderIcons`, `LclLogo`, `InfoCard`, `BottomSheet`, `DatePicker`, `TopicPills`, `ContextButton`, `ContextTag`, `ChatDisclaimer`, `ViewOnlyBadge`, `VisualizationDisclaimer`, `CopySelectionTooltip`, `ChatStatusInfo`, `PanelSearchInput`, `AreaCardMenu`, `ChartCardSkeleton`, `ScrollableTableWrapper`, `WidgetErrorBoundary` and `DownloadMenu`. Import each from `@/src/shared/ui/<name>`; there is no barrel, so prerendered pages pull in only what they use.
- `lib/bbox/`, `lib/calculate-area-km2/`, `lib/format-area/`, `lib/format-text/`, `lib/format-year-range/`, `lib/format-canopy-threshold/`, `lib/generate-random-name/`, `lib/date-axis/`, `lib/selection-polygons/` — pure, domain-free helpers (bbox maths, area, text/year/threshold formatting, random area names, daily date axes, selection polygons). Import each from `@/src/shared/lib/<folder>/<file>`.
- `lib/chart-export/` — `export-chart-image.ts` (chart → PNG, `chartImageFilename`, `csvFilename`). Separate from `lib/csv`.
- `lib/maplibre/` — MapLibre plumbing shared by the main map and the dashboards map: `maplibre-worker.ts` (side-effect import: sets the worker URL, import it first), `basemap-tile-url.ts`, and `primary-forest-tile-protocol.ts` (registers its protocol through `registerPrimaryForestProtocol`).
- `lib/i18n/ui-locale.ts` — `uiLocale`, the display locale for formatting.
- `lib/hooks/` — generic React hooks: `use-document-title`, `use-intersection-observer`, `use-prefers-reduced-motion`.
- `lib/exploration-layout/` — pure geometry (widths, insets, offsets, z-index) of the desktop chat + catalogue + map layout; read by `mapStore`, the panels and the features.
- `ui/exploration-panel/chat-panel-shared.ts` — the chat panel card style and disclaimer text.
- `ui/panel-list/` (`PanelList` and its `Panel*` parts) and `ui/catalog-card/` (`CatalogCard`) — the catalogue/areas panel list and card layout.
- `types/speech-recognition.d.ts` — ambient Web Speech API types for `useSpeechInput`.
