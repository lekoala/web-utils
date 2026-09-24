/**
 * Create a detached DocumentFragment from static HTML plus safe dynamic child content.
 * Dynamic values never enter `innerHTML`: they are inserted afterwards as text or DOM.
 *
 * Interpolations are intentionally supported only in normal child-content positions,
 * not inside tags, attributes or raw-text elements such as script/style/textarea.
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
