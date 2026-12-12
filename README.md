# @lekoala/web-utils

Small, zero-runtime-dependency browser utilities shared by lightweight web components and demos.

The package is intentionally **not** a general-purpose utility library.

## Principles

- Pure ESM.
- Zero runtime dependencies.
- No prototype patches, globals, observers, or import-time DOM access.
- Source-first: consumers bundle/transpile for their own browser target.
- JSDoc is the source of truth; `.d.ts` files are generated with TypeScript.
- Explicit subpath exports: there is deliberately no root `@lekoala/web-utils` barrel.
- `sideEffects: false` so bundlers can safely tree-shake.
- DOM helpers follow native argument order: `target` first.
- No implicit passive event listeners: behavior that can affect `preventDefault()` is explicit.
- Prefer small native wrappers over mini-frameworks.

## API policy

The public API is **only** the subpaths declared in `package.json` `exports` and the symbols each module exports. Everything else is internal and can change at any time.

New helpers should be generic, useful across projects, keep a small surface, follow the existing conventions, and come with tests. Contextual helpers and third-party adapters stay in their consumer project.

## Browser vs SSR

Importing any module is SSR-safe: no module touches the DOM, globals, or observers at import time. A few helpers are browser-only at call time when their implicit default is used.

`css/bundle` runs in Node and Bun. The `css` subpath also works in browsers.

| Subpath                               | Browser-only when calling without                     |
| ------------------------------------- | ----------------------------------------------------- |
| `dom/*`                               | an explicit `root` / `doc` / `parent` where supported |
| `custom-elements.defineCustomElement` | an explicit `registry`                                |
| `url.isExternalUrl`                   | an explicit `base` (needs `location`)                 |

Within `form`, `formDataToObject` works in any runtime with `FormData`; `onFormReset` is browser-only at call time because it observes DOM reset events. Its resolver mode also requires a document.

## Install

```sh
bun add @lekoala/web-utils
```

or:

```sh
npm install @lekoala/web-utils
```

## Usage

```js
import { debounce } from "@lekoala/web-utils/timing";
import { camelToDash, interpolate } from "@lekoala/web-utils/string";
import { appendParams } from "@lekoala/web-utils/url";
import { qs, qsa } from "@lekoala/web-utils/dom/query";
import { on, dispatch } from "@lekoala/web-utils/dom/events";
```

For a component that uses several DOM primitives, a DOM-only convenience barrel is available:

```js
import { ce, html, on, qs, setAttr } from "@lekoala/web-utils/dom";
```

Prefer the narrower subpath when a module only needs one domain.

## Civil dates and calendars

`civil-date` works with canonical Gregorian dates (`YYYY-MM-DD`) and months (`YYYY-MM`) in years `0000` to `9999`. Date calculations use UTC internally. `parseCivilDate` returns fields or `null`. Other operations throw a `RangeError` on invalid or out-of-domain values. Month and year addition constrain the day to the end of the target month.

```js
import { addMonths, civilWeekday } from "@lekoala/web-utils/civil-date";
import { collectVisibleDayOffsets } from "@lekoala/web-utils/civil-calendar";

addMonths("2024-01-31", 1); // "2024-02-29"
collectVisibleDayOffsets(civilWeekday("2026-12-11"), 3, new Set([6, 7])); // [0, 3, 4]
```

`civil-calendar` takes ISO weekdays (Monday = 1, Sunday = 7) and returns offsets in days. Apply the offsets with the date representation your component uses.

## CSS

`minifyCss(css)` removes comments and layout whitespace while preserving native CSS syntax, fallback declarations, and custom property values. It keeps a short comment when removing it would join tokens.

```js
import { minifyCss } from "@lekoala/web-utils/css";

const minified = minifyCss(source);
```

`bundleCss(entry, options?)` resolves local `@import` rules and npm package exports using the runtime's CommonJS resolver. It returns a CSS string. Relative `url()` paths are rebased to `outDir`, which defaults to the entry file's directory. The caller writes the bundle and serves its assets.

```js
import { bundleCss } from "@lekoala/web-utils/css/bundle";
import { writeFile } from "node:fs/promises";

const css = await bundleCss("src/app.css", {
  minify: true,
  outDir: "dist",
  // See every relative reference before it is rewritten. Throw to reject it.
  validateUrl: ({ file, target }) => {
    if (/[/\\]node_modules[/\\]/.test(file) || /[/\\]node_modules[/\\]/.test(target)) {
      throw new Error(`Unserved asset: ${target}`);
    }
  },
});
await writeFile("dist/app.min.css", css);
```

`validateUrl` receives the stylesheet that authored the reference, the decoded URL value, and the absolute target path (query and fragment removed). It runs for every relative `url()` asset reference that depends on a filesystem location, including one the bundler would copy unchanged, and before any custom property rejection. CSS `@import` targets are resolved and inlined by the bundler and never reach it. Data URLs, root-relative paths, fragments and CSS schemes never reach it. The callback must be synchronous and its return value is ignored: the scanner cannot await, so a returned promise is refused with a `TypeError` instead of surfacing later.

`allowExternalImports: false` refuses any `http:`, protocol-relative or root-relative `@import` instead of preserving it. Use it for a closed artifact that must contain no surviving import; the default keeps external imports in place for consumer bundles.

Local imports support UTF-8 stylesheets, `layer` for anonymous layers, and `layer(name)` for named layers. The bundler rejects local imports with media queries or `supports()`, circular imports, and namespace rules in a merged bundle. External imports stay in place, including their modifiers and repetitions. An external import that would land after rules or inside a layer causes an error. Asset rebasing supports `url()` and quoted image options in `image-set()`. For standalone JavaScript builds, reuse the returned string for both the CSS asset and the embedded stylesheet.

Relative URLs in untyped custom properties resolve against the stylesheet that uses the value. The bundler rejects relative asset URLs in custom properties when it merges stylesheets or changes the output directory. It also rejects query-only references in custom properties because they depend on the output filename. Use a root-relative or absolute URL for a custom property shared across stylesheets.

## Safe HTML templates

`html` is deliberately much smaller than a rendering library. It exists for the common case where a handful of `document.createElement()` calls make simple markup hard to read.

```js
import { html } from "@lekoala/web-utils/dom/html";

const row = html.one`
  <span class="person">
    <span>${initials(item.label)}</span>
    <strong>${item.label}</strong>
    <span>${item.data.role} · ${item.data.team}</span>
  </span>
`;
```

The static template is parsed once and cached. Dynamic `${...}` values never enter `innerHTML`: they are inserted afterwards as text, DOM nodes, or flattened iterables of those values.

```js
const value = '<img src=x onerror="alert(1)">';
const fragment = html`<strong>${value}</strong>`;
// value is text, not markup
```

Supported child values are intentionally boring:

- strings, numbers and other scalar values become text;
- `Node` / `DocumentFragment` values are inserted directly;
- arrays and other iterables are flattened recursively;
- `null`, `undefined` and `false` render nothing.

The normal tag returns a `DocumentFragment`:

```js
container.append(html`
  <ul>
    ${items.map((item) => html`<li>${item.label}</li>`)}
  </ul>
`);
```

`html.one` returns the single root `Element` and rejects multiple roots:

```js
const button = html.one`<button>${label}</button>`;
button.disabled = disabled;
button.addEventListener("click", save);
```

That last split is intentional: templates describe structure and child content; native DOM APIs still handle attributes, properties and events. Interpolations inside tags or attributes are rejected instead of introducing a second template grammar. Holes placed as the text of `script`, `style` — including inside SVG/MathML foreign content, where those elements are not raw-text — or `noscript` are rejected as well, so a dynamic value can never become script text or a stylesheet.

Trust boundary: the static markup, `Node` values passed as holes, and registered custom elements are trusted code — `html` does not sanitize them. Sink rejection is enforced at template compilation and again just before each hole is replaced (covering markers moved by upgrade reactions), but a component that later moves children into `script`/`style` on insertion or afterwards is responsible for that behavior.

```js
// Not supported on purpose:
html`<button class="${variant}">${label}</button>`;

// Keep it native:
const button = html.one`<button>${label}</button>`;
button.className = variant;
```

`html.one` is honestly typed as `Element`: `` html.one`<svg>…</svg>` `` is valid. When the caller needs an `HTMLElement` (`dataset`, `hidden`, `focus()`…), use `html.element`, which checks the root at runtime and throws otherwise — the return type is a guarantee, not a cast:

```js
const card = html.element`<article>${title}</article>`;
card.dataset.state = state;
```

Fragments are adopted into the live `document`, so custom elements upgrade immediately: `ownerDocument === document` and properties assigned before insertion reach real setters. As a consequence, custom-element constructors run during the `html` call itself (`connectedCallback` still waits for insertion). `html.one`/`html.element` return a detached root (`parentNode === null`); only HTML whitespace (`\t\n\f\r `) around it is ignored — a non-breaking space is real text and is rejected.

Two DOM details worth knowing: `<table>${rows}</table>` inserts `<tr>` directly under `<table>` without a `<tbody>` (use `<tbody>${rows}</tbody>` when selectors expect one), and passing the same node in two holes keeps a single copy at the last position.

### Restricted presentation templates

Use `html.safe` when a template should only produce ordinary HTML presentation content. It returns a `DocumentFragment`; `html.safe.one` returns exactly one detached `HTMLElement`.

```js
const card = html.safe.one`
  <article class="card">
    <h2>${title}</h2>
    <ul>${items.map((item) => html.safe`<li>${item.label}</li>`)}</ul>
    <a href="/help">Help</a>
  </article>
`;

html.safe`<iframe></iframe>`; // TypeError
html.safe`<svg></svg>`; // TypeError
html.safe`<span onclick="run()">Run</span>`; // TypeError
html.safe`<a href="javascript:run()">Run</a>`; // TypeError
```

The policy is an explicit allowlist. An unsupported element or attribute in the parsed template or an interpolated node throws a `TypeError`; it is not silently removed. Strings are still text, and holes are still limited to child content.

Allowed elements:

```text
a abbr address article aside b bdi bdo blockquote br caption code col colgroup
data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6
header hgroup hr i ins kbd li main mark nav ol p pre q rp rt ruby s samp section
small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr
```

Allowed attributes are `class`, `title`, `lang`, `dir`, `hidden`, `role` and `aria-*`, plus these element-specific attributes:

| Element              | Attributes                            |
| -------------------- | ------------------------------------- |
| `a`                  | `href`                                |
| `col`, `colgroup`    | `span`                                |
| `data`, `li`         | `value`                               |
| `details`            | `open`                                |
| `ol`                 | `start`, `reversed`, `type`           |
| `td`                 | `colspan`, `rowspan`                  |
| `th`                 | `colspan`, `rowspan`, `scope`, `abbr` |
| `del`, `ins`, `time` | `datetime`                            |

Links must resolve to HTTP(S). Relative URLs are resolved against `document.baseURI` and stored as absolute URLs, so moving the result or changing the base later cannot change the checked destination. This checks the URL scheme, not whether the destination is trustworthy.

Scripts, styles, SVG/MathML, custom elements (including `is`), templates, embedded content, images/media and form controls are excluded. So are `on*`, inline `style`, `id`/`name`, `data-*`, `target` and `ping`. There is no option to relax this policy; use ordinary `html` for trusted structures that need these features.

`download` and `tabindex` are also intentionally excluded from this presentation policy: it does not configure downloads or keyboard focus. Trusted component code can manage focus explicitly after construction. `del`/`ins` accept `datetime`, but their URL-bearing `cite` attribute remains excluded.

DOM values are **reconstructed as allowed light DOM**, not moved or imported: listeners, property handlers, other JavaScript properties and shadow trees are not copied. Source nodes and live collections remain intact, and repeated nodes produce separate copies. Every interpolation is checked again, even if it came from an earlier `html.safe` call.

DOM reconstruction uses an iterative traversal, without a fixed depth cutoff; available memory and browser DOM limits still apply. This does not impose a resource budget on inputs or change recursive iterable flattening. The helper `copySafeNode` is exported only for internal module sharing: its source and generated declaration are implementation details, not supported package entry points. The public API is `html.safe` / `html.safe.one`.

This policy applies when constructing the result. It does not undo effects from creating an input node, sandbox JavaScript getters/iterators, constrain later DOM edits, or prevent application code from interpreting classes/attributes. Static template source remains developer-authored; this API is not a raw-HTML sanitizer for user-supplied markup. For that use case, use a maintained sanitizer as described in the [OWASP HTML sanitization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#html-sanitization).

## Embedded JSON payloads

`readJsonScript` reads server-embedded data, typically `<script type="application/json">`, with one uniform behavior:

```js
import { readJsonScript } from "@lekoala/web-utils/dom/json";

const payload = readJsonScript(root.querySelector("[data-events]")); // unknown
```

- a missing element or blank content returns `undefined` (distinct from an explicit `null` payload);
- invalid JSON throws a `SyntaxError` naming the element, with the parser error as `cause`;
- the result is `unknown` on purpose: validate it where its shape is known.

## Form reset

`onFormReset(form, onSettle, options?)` reports when a native reset can no
longer change or be cancelled:

```js
import { onFormReset } from "@lekoala/web-utils/form";

const controller = new AbortController();
const stop = onFormReset(
  form,
  ({ accepted, attempts }) => {
    if (accepted) reconcileWithNativeValues(attempts);
  },
  {
    signal: controller.signal,
    onStart: (attempt) => {
      // Runs inside the reset event, before the cancellation decision.
      revisionByAttempt.set(attempt.id, currentRevision);
    },
  },
);
```

The `reset` event is cancelable and runs before the browser restores the
controls. A listener registered later, or an ancestor listener, can still
cancel it. `onStart` runs synchronously for every attempt so the consumer can
gate asynchronous work; `onSettle` runs once in a later task, after the event
dispatch and the native reset algorithm. A microtask is not a valid boundary:
on a trusted reset-button activation in Chromium, Firefox and WebKit, a
microtask queued from the first listener ran before a later cancelling
listener and before restoration, seeing the old value and
`defaultPrevented === false`; the task saw the restored value or `true`.

`attempts` lists every reset observed before that settlement, in order, as
`{ id, accepted }`. `accepted` is true when at least one attempt was accepted;
a cancelled attempt never undoes an accepted one. Attempt ids are local to the
subscription and increase in observation order. To keep a newer application
write, a consumer records its own revision per attempt id in `onStart` and
compares the current revision with the last accepted attempt at settlement;
the utility never knows the value or the revision itself. The reset listener
runs in the capture phase, so `onStart` precedes a bubble listener registered
earlier on the form; a write that listener performs during the event counts as
newer. It cannot precede an application capture listener registered earlier on
the same target, and the native algorithm still restores its defaults after
every listener, so the consumer re-asserts the newer value at settlement.

Listeners and a pending settlement are dropped when the `AbortSignal` aborts.
The returned cleanup function does the same and is idempotent.

The guarantee stops at the task boundary: application code that runs between
`form.reset()` and `onSettle`, including `form.requestSubmit()`, observes the
unreconciled component. There is no native post-reset event to close that gap.
Reset events are not composed, so the form reference is the observation point:
a form inside an open or closed shadow root works without a document listener.
Pass a resolver instead, `() => control.form`, to follow a form the control
joins after enhancement: that mode listens on the current document in the
capture phase and filters by the resolved form. A form in another document,
such as an iframe, needs a subscription in that document.

## Public subpaths

| Subpath           | Main helpers                                                                          |
| ----------------- | ------------------------------------------------------------------------------------- |
| `array`           | `toArray`                                                                             |
| `string`          | `camelize`, `dashToCamel`, `camelToDash`, `interpolate`, `stripDiacritics`, `slugify` |
| `value`           | `toBool`, `toInt`, `toFloat`, `stringToValue`                                         |
| `civil-date`      | Gregorian validation, arithmetic, weekdays and ISO week numbers                       |
| `civil-calendar`  | Week starts, month grids and visible-day offsets                                      |
| `timing`          | `debounce` (`cancel`, `flush`), `debounceLeading`, `throttle`, `debounceFrame`        |
| `url`             | `appendParams`, `isExternalUrl`                                                       |
| `form`            | `formDataToObject`, `onFormReset`                                                     |
| `css`             | `minifyCss`                                                                           |
| `css/bundle`      | `bundleCss` (Node and Bun)                                                            |
| `dom/query`       | `qs`, `qsa`, `byId`                                                                   |
| `dom/create`      | `ce`, `insertAfter`, `parseHTML`                                                      |
| `dom/html`        | `html`, `html.one`, `html.element`, `html.safe`, `html.safe.one`                      |
| `dom/json`        | `readJsonScript`                                                                      |
| `dom/attrs`       | attribute/dataset helpers plus declarative value parsers                              |
| `dom/classes`     | class helpers and `classTokens`                                                       |
| `dom/events`      | `on`, `off`, `once`, `dispatch`                                                       |
| `dom/ready`       | `domReady`                                                                            |
| `custom-elements` | `defineCustomElement`, `upgradeProperties`                                            |

## Attribute parsing

The DOM attribute module also contains the small parsers duplicated by consumer components:

```js
import {
  parseBooleanAttribute,
  parseEnumAttribute,
  parseIntegerListAttribute,
} from "@lekoala/web-utils/dom/attrs";
```

They remain pure functions: they parse values but do not impose component defaults or read component state.

## String conversion edge cases

The naming helpers are intentionally narrow. Verified behavior:

| Input       | `camelize` | `dashToCamel` | `camelToDash` |
| ----------- | ---------- | ------------- | ------------- |
| `foo-bar`   | `fooBar`   | `fooBar`      | —             |
| `foo_bar`   | `fooBar`   | `foo_bar`     | —             |
| `foo.bar`   | `fooBar`   | `foo.bar`     | —             |
| `URL value` | `urlValue` | —             | —             |
| `hello-`    | `hello-`   | —             | —             |
| `café-bar`  | `caféBar`  | —             | —             |
| `fooBar`    | —          | —             | `foo-bar`     |
| `fooBAR`    | —          | —             | `foo-bar`     |
| `URLValue`  | —          | —             | `urlvalue`    |
| `fooBarURL` | —          | —             | `foo-bar-url` |

`stripDiacritics` removes only combining diacritic marks and recomposes to NFC, so standalone `^`, `` ` `` and `·` survive and precomposed text keeps its length; `ł`, `ß`, `ø` have no decomposition and are kept as-is. `camelize` likewise preserves accents in precomposed and decomposed input (lowercased, then NFC-normalized).

## DOM behavior notes

- `classTokens(...names)` splits strings on ASCII whitespace and returns unique class tokens in first-seen order. Other values are ignored.
- `upgradeProperties(element, properties)` replays own properties assigned before custom-element definition through their prototype setters. Call it when the element is ready to receive the properties in the supplied order.

- `setAttr` removes the attribute for `null`, `undefined` **and `false`** (matching `html`, where `false` renders nothing); use `toggleAttr` for explicit boolean control.
- `hasClass`/`toggleClass` accept space-separated names like `addClass`/`removeClass`; `on`/`off`/`once` accept an array or a whitespace-separated type string (`"click keydown"`).
- `isExternalUrl` reports any input as external when the base has an opaque origin (`file:`, `about:blank`, `data:`), keeping `rel="noopener"`/warning gates safe on such pages.
- `byId` accepts a `Document`, `ShadowRoot` or `DocumentFragment` as root.

## Development

The repository follows the same lightweight Bun + Biome + checked-JS setup as the sibling component repositories.

```sh
bun install
bun run verify
```

Useful individual commands:

```sh
bun run test
bun run typecheck
bun run types
bun run lint
bun run format
bunx playwright install chromium firefox webkit
bun run test:browser
```

`bun run types` generates the published declarations in `types/` from the JSDoc-annotated JavaScript source.

The browser CI job installs Chromium, Firefox and WebKit and runs `test:browser`, including the restricted-template policy and the foreign script/style, custom-element upgrade and live-collection regressions. `verify` remains the fast local lint/type/unit-test check.
