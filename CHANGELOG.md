# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<<<<<<< HEAD
## [Unreleased]

### Added

- `form`: `onFormReset()` reports the settled outcome of native form resets, with synchronous per-attempt observation, deferred cancellation-aware settlement, attempt ids, AbortSignal cleanup and shadow-root support.
=======
## [0.5.0] - 2026-12-12

### Added

- `css/bundle`: `validateUrl` option receives every relative `url()` reference before rebasing, so a consumer can enforce an asset-serving policy with the source stylesheet and resolved target.
- `css/bundle`: `allowExternalImports: false` refuses every external `@import`, for artifacts that must contain no surviving import.
>>>>>>> origin/master

## [0.4.0] - 2026-12-11

### Added

- `css` and `css/bundle` provide conservative CSS minification and import bundling with cascade layers and relative URL rebasing.
- `civil-date`: canonical Gregorian date parsing, arithmetic and ISO weekday and week helpers.
- `civil-calendar`: week starts, whole-month grids and visible dates as civil-day offsets.
- `dom/html`: `html.safe` and `html.safe.one` for restricted presentation markup. Explicit element/attribute allowlists reject active content, foreign namespaces, custom elements and unsafe link schemes. Interpolated nodes are rebuilt as allowed light DOM without listeners, JavaScript properties or shadow trees; source nodes are preserved.
- Browser tests and a CI job covering Chromium, Firefox and WebKit, including the restricted policy and the earlier script/style, custom-element and live-collection regressions.
- `custom-elements`: `upgradeProperties` replays pre-definition properties through their setters.
- `dom/classes`: `classTokens` returns unique class tokens from string arguments.

### Changed

- Development tooling updated: Bun 1.4.5, Biome 2.6.10, Playwright 1.66.0, happy-dom 21.0.4, `@types/node` 26.6.12 and `temporal-polyfill` 1.0.9. No runtime changes.

### Fixed

- `dom/html`: restricted templates accept `datetime` on `del`/`ins` while still rejecting `cite`; DOM reconstruction uses an iterative traversal to avoid JavaScript call-stack overflow on deeply nested input.
- `dom/html`: reject interpolations under `script`/`style` in SVG/MathML foreign content and under `noscript`, closing the script-execution (WebKit) and stylesheet-injection gaps. Validation runs once per static template and is rechecked just before each hole is replaced, covering markers relocated by custom-element upgrade reactions during `document.importNode()`.
- `dom/html`: hole markers carry a per-module random prefix and indices are range/uniqueness-checked, so a static `<!--web-utils-hole:0-->` comment can neither divert a value nor mask an invalid interpolation.
- `dom/html`: adopt fragments into the live `document` (`document.importNode`), so custom elements upgrade immediately, `ownerDocument === document`, and pre-insertion property assignments reach real setters. Custom-element constructors now run during the `html` call (`connectedCallback` still waits for insertion).
- `dom/html`: snapshot iterables before insertion, so live `NodeList`/`HTMLCollection` values move every node instead of every other one.
- `dom/html`: accept nodes from other realms (iframe documents) as DOM instead of rendering `"[object HTMLDivElement]"`.
- `dom/html`: `html.one`/`html.element` return a detached root (`parentNode === null`), accept single roots from another realm via `nodeType`/namespace checks instead of local `instanceof`, and only treat HTML whitespace as ignorable — a non-breaking-space root is now rejected instead of silently dropped.
- `string`: `camelize` keeps Unicode letters and combining marks (`café-bar` → `caféBar`, decomposed `e` + U+0301 and `İ` keep their accents) via lowercase-then-NFC normalization.
- `string`: `stripDiacritics` removes only combining diacritic marks and recomposes to NFC — standalone `^`, `` ` ``, `·` survive and `slugify` keeps them as separators.
- `dom/attrs`: `setAttr(..., false)` removes the attribute instead of writing `"false"`; use `toggleAttr` for explicit boolean control.
- `dom/classes`: `hasClass`/`toggleClass` accept space-separated names like `addClass`/`removeClass` instead of throwing or returning `false`.
- `dom/events`: `on`/`off`/`once` split whitespace-separated type strings, so `"click keydown"` registers both types.
- `url`: `isExternalUrl` reports external for opaque-origin bases (`file:`, `about:blank`, `data:`).
- `dom/query`: `byId` accepts `Document`, `ShadowRoot` or `DocumentFragment` roots.

## [0.3.0] - 2026-09-24

### Added

- `dom/html`: `html.element` — like `html.one`, but the root is checked to be an `HTMLElement` at runtime, so its return type is a guarantee rather than a cast. `html.one` keeps returning `Element` (SVG and MathML roots stay valid).
- `dom/json`: `readJsonScript` — read a server-embedded JSON payload as `unknown`: `undefined` for a missing element or blank content, a `SyntaxError` naming the element (parser error as `cause`) for invalid JSON.
- `test/typecheck.js`: type-level contract for these return types, checked by `bun run typecheck`.

## [0.2.0] - 2026-09-14

### Added

- `dom/html`: minimal cached `html` tagged template with safe child interpolation, iterable composition and `html.one` for single-root markup.
- `dom/attrs`: `parseBooleanAttribute`, `parseIntegerListAttribute` and `parseEnumAttribute`, extracted from recurring component patterns.
- `timing`: `debounce().flush()` to immediately run a pending invocation, matching the control needed by `data-grid`.

### Changed

- Development setup aligned with the current component repositories: Bun package metadata, Biome project config, strict checked-JS `jsconfig.json`, TypeScript declaration build and Bun-based CI.
- Added `.gitattributes` line-ending normalization for cross-platform development.

## [0.1.0] - 2026-08-15

### Added

- `array`: `toArray`.
- `string`: `camelize`, `dashToCamel`, `camelToDash`, `interpolate`, `stripDiacritics`, `slugify`.
- `value`: `toBool`, `toInt`, `toFloat`, `stringToValue`.
- `timing`: `debounce`, `debounceLeading`, `throttle`, `debounceFrame`.
- `url`: `appendParams`, `isExternalUrl`.
- `form`: `formDataToObject`.
- `dom`: `qs`, `qsa`, `byId` (`dom/query`), `ce`, `insertAfter`, `parseHTML` (`dom/create`), attribute and dataset helpers (`dom/attrs`), class helpers (`dom/classes`), `on`, `off`, `once`, `dispatch` (`dom/events`), `domReady` (`dom/ready`).
- `custom-elements`: `defineCustomElement`.
