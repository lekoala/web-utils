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
declare function htmlTag(strings: TemplateStringsArray, ...values: unknown[]): DocumentFragment;
/**
 * Create exactly one root Element. Whitespace and comments around that element
 * are ignored; any other sibling content is rejected.
 *
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {Element}
 */
declare function htmlOne(strings: TemplateStringsArray, ...values: unknown[]): Element;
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
declare function htmlElement(strings: TemplateStringsArray, ...values: unknown[]): HTMLElement;
/**
 * Minimal safe HTML tagged template.
 *
 * @type {typeof htmlTag & { one: typeof htmlOne, element: typeof htmlElement }}
 */
export declare const html: typeof htmlTag & {
    one: typeof htmlOne;
    element: typeof htmlElement;
};
export {};
