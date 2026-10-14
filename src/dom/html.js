import { copySafeNode } from "./html-safe.js";

// Per-module random marker prefix: a literal `<!--web-utils-hole:0-->` in the
// static template cannot forge a hole, so it can neither divert a dynamic
// value to the wrong position nor mask an invalid interpolation.
const MARKER = `web-utils-hole-${Math.random().toString(36).slice(2)}:`;
const templateCache = new WeakMap();

/**
 * Realm-safe element check: `instanceof Element` fails for nodes from another
 * realm (e.g. an iframe document), whose adoption does not change their
 * prototype chain.
 *
 * @param {unknown} value
 * @returns {value is Element}
 */
function isElement(value) {
  if (value instanceof Element) return true;
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    /** @type {{ nodeType?: unknown }} */ (value).nodeType === Node.ELEMENT_NODE
  );
}

/**
 * @param {unknown} value
 * @returns {value is Node}
 */
function isDomNode(value) {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (/** @type {{ nodeType?: unknown }} */ (value).nodeType) === "number" &&
    typeof (/** @type {{ cloneNode?: unknown }} */ (value).cloneNode) === "function"
  );
}

/**
 * @param {unknown} value
 * @returns {value is Iterable<unknown>}
 */
function isIterable(value) {
  if (value == null || typeof value === "string") return false;
  return typeof (/** @type {{ [Symbol.iterator]?: unknown }} */ (value)[Symbol.iterator]) === "function";
}

/**
 * @param {DocumentFragment} parent
 * @param {unknown} value
 * @param {string | null} [safeBaseURL] Reconstruct allowed nodes when non-null.
 * @returns {void}
 */
function appendValue(parent, value, safeBaseURL = null) {
  if (value == null || value === false) return;
  if (value instanceof Node || isDomNode(value)) {
    parent.append(
      safeBaseURL === null
        ? /** @type {Node} */ (value)
        : copySafeNode(/** @type {Node} */ (value), parent.ownerDocument, safeBaseURL),
    );
  } else if (isIterable(value)) {
    // Snapshot live collections (NodeList/HTMLCollection): appending moves
    // nodes out of the source, which would otherwise skip every other node.
    for (const item of Array.from(/** @type {Iterable<unknown>} */ (value))) {
      appendValue(parent, item, safeBaseURL);
    }
  } else {
    parent.append(parent.ownerDocument.createTextNode(String(value)));
  }
}

/**
 * Element names whose direct text children execute or apply globally, even in
 * foreign content (SVG/MathML) where they are normal elements instead of
 * raw-text elements. `noscript` is included so templates behave identically
 * whether the inert template document parses scripting-enabled or not.
 */
const REJECTED_SINK = new Set(["script", "style", "noscript"]);

/**
 * Reject holes placed as direct text content of a sink element, whatever the
 * namespace. Runs once per static template inside compile(), so the cost is
 * cached. Holes inside HTML raw-text elements (script/style/textarea/title…)
 * never produce a comment marker and are still caught by the hole-count check
 * in htmlTag.
 *
 * @param {HTMLTemplateElement} template
 * @returns {void}
 */
function validateTemplate(template) {
  const walker = template.ownerDocument.createTreeWalker(template.content, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) {
    const node = /** @type {Comment} */ (walker.currentNode);
    if (!node.data.startsWith(MARKER)) continue;
    const parent = node.parentElement;
    if (parent && REJECTED_SINK.has(parent.localName.toLowerCase())) {
      throw new TypeError("html interpolations are only supported in child content");
    }
  }
}

/**
 * @param {TemplateStringsArray} strings
 * @returns {HTMLTemplateElement}
 */
function compile(strings) {
  let template = templateCache.get(strings);
  if (template) return template;

  template = document.createElement("template");
  template.innerHTML = strings
    .map((part, index) => `${part}${index < strings.length - 1 ? `<!--${MARKER}${index}-->` : ""}`)
    .join("");
  validateTemplate(template);
  templateCache.set(strings, template);
  return template;
}

/**
 * Create a detached DocumentFragment from static HTML plus safe dynamic child content.
 * Dynamic values never enter `innerHTML`: they are inserted afterwards as text or DOM.
 *
 * Interpolations are intentionally supported only in normal child-content positions,
 * not inside tags, attributes or raw-text elements such as script/style/textarea.
 * Holes under `script`, `style` (including SVG/MathML foreign content) and
 * `noscript` are rejected.
 *
 * The fragment is adopted into the live `document` via `document.importNode()`,
 * so custom elements upgrade immediately, `ownerDocument === document`, and
 * properties assigned before insertion hit real setters instead of shadowing
 * them. Custom-element constructors therefore run during the `html` call
 * itself (`connectedCallback` still waits for insertion).
 *
 * Hole markers carry a per-module random prefix and are revalidated (sink
 * context, index range and uniqueness) just before replacement, so a literal
 * comment in the static markup can neither divert a value nor mask an
 * invalid interpolation — even if upgrade reactions moved markers.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {DocumentFragment}
 */
function htmlTag(strings, ...values) {
  return renderTemplate(strings, values);
}

/**
 * @param {TemplateStringsArray} strings
 * @param {unknown[]} values
 * @param {boolean} [safe]
 * @returns {DocumentFragment}
 */
function renderTemplate(strings, values, safe = false) {
  const template = compile(strings);
  const baseURL = safe ? document.baseURI : null;
  const fragment =
    baseURL === null
      ? document.importNode(template.content, true)
      : /** @type {DocumentFragment} */ (copySafeNode(template.content, document, baseURL));
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_COMMENT);
  /** @type {Comment[]} */
  const holes = [];

  while (walker.nextNode()) {
    const node = /** @type {Comment} */ (walker.currentNode);
    if (node.data.startsWith(MARKER)) holes.push(node);
  }

  if (holes.length !== values.length) {
    throw new TypeError("html interpolations are only supported in child content");
  }

  /** @type {Set<number>} */
  const seen = new Set();
  for (const hole of holes) {
    // Revalidate the live context: custom-element reactions run during
    // document.importNode() above and may have moved a marker (e.g. into a
    // script or style element) after compile-time validation.
    const parent = hole.parentElement;
    if (parent && REJECTED_SINK.has(parent.localName.toLowerCase())) {
      throw new TypeError("html interpolations are only supported in child content");
    }
    const index = Number(hole.data.slice(MARKER.length));
    if (!Number.isInteger(index) || index < 0 || index >= values.length || seen.has(index)) {
      throw new TypeError("html interpolations are only supported in child content");
    }
    seen.add(index);
    const content = document.createDocumentFragment();
    appendValue(content, values[index], baseURL);
    hole.replaceWith(content);
  }

  return fragment;
}

/**
 * HTML whitespace (`\t\n\f\r `) only: a non-breaking space or other Unicode
 * whitespace at the root is real text content and is rejected instead of
 * being silently dropped.
 */
const HTML_SPACE = /^[\t\n\f\r ]*$/;

/**
 * @param {DocumentFragment} fragment
 * @param {string} name
 * @returns {Element}
 */
function singleRoot(fragment, name) {
  const nodes = [...fragment.childNodes].filter((node) => {
    if (node.nodeType === Node.COMMENT_NODE) return false;
    return node.nodeType !== Node.TEXT_NODE || !HTML_SPACE.test(node.textContent ?? "");
  });

  if (nodes.length !== 1 || !isElement(nodes[0])) {
    throw new TypeError(`${name} expects exactly one root element`);
  }

  const root = nodes[0];
  // Detach from the throwaway fragment so the returned element has
  // parentNode === null instead of a lingering #document-fragment parent.
  root.remove();
  return root;
}

/**
 * Create exactly one root Element. Whitespace and comments around that element
 * are ignored; any other sibling content is rejected.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {Element}
 */
function htmlOne(strings, ...values) {
  return singleRoot(htmlTag(strings, ...values), "html.one");
}

/**
 * Like html.one, but the root is checked to be an HTMLElement at runtime, so the
 * HTMLElement return type is a guarantee rather than a cast. Non-HTML roots
 * (`<svg>`, MathML) are rejected: use html.one for those.
 *
 * The HTML check is namespace-based rather than `instanceof`-based, so roots
 * from another realm (e.g. an iframe document) are accepted when they are
 * HTML elements.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {HTMLElement}
 */
function htmlElement(strings, ...values) {
  const root = singleRoot(htmlTag(strings, ...values), "html.element");
  if (!(root instanceof HTMLElement) && root.namespaceURI !== "http://www.w3.org/1999/xhtml") {
    throw new TypeError("html.element expects an HTML root element; use html.one for SVG or MathML");
  }
  return /** @type {HTMLElement} */ (root);
}

/**
 * Restricted HTML presentation template. Unsupported elements/attributes throw.
 * Only allowlisted HTML elements and attributes are accepted, including in DOM
 * interpolations. Links resolve against document.baseURI and must use HTTP(S).
 * Scripts, styles, embeds, SVG/MathML, custom elements, forms, event attributes,
 * id/name and data-* are not allowed. Dynamic strings remain plain text.
 *
 * Input nodes are copied as allowed light DOM, never moved: listeners, JS
 * properties and shadow trees are not copied. Registered components do not
 * upgrade during reconstruction. This is a construction-time policy; later DOM
 * edits, application event handlers and executable JS inputs remain trusted.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {DocumentFragment}
 */
function htmlSafe(strings, ...values) {
  return renderTemplate(strings, values, true);
}

/**
 * Like html.safe, returning exactly one detached HTML element.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {HTMLElement}
 */
function htmlSafeOne(strings, ...values) {
  return /** @type {HTMLElement} */ (singleRoot(htmlSafe(strings, ...values), "html.safe.one"));
}

/**
 * Minimal safe HTML tagged template.
 *
 * @type {typeof htmlTag & {
 *   one: typeof htmlOne,
 *   element: typeof htmlElement,
 *   safe: typeof htmlSafe & { one: typeof htmlSafeOne }
 * }}
 */
export const html = Object.assign(htmlTag, {
  one: htmlOne,
  element: htmlElement,
  safe: Object.assign(htmlSafe, { one: htmlSafeOne }),
});
