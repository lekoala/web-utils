/**
 * Split strings on ASCII whitespace, like the DOM class attribute. Discard
 * duplicates in order of first appearance and ignore non-string inputs.
 *
 * @param {...unknown} names
 * @returns {string[]}
 */
export declare function classTokens(...names: unknown[]): string[];
/**
 * Test whether the element has every given class. Space-separated names are
 * accepted, matching `addClass`/`removeClass`.
 *
 * @param {Element} element
 * @param {string} name
 * @returns {boolean}
 */
export declare function hasClass(element: Element, name: string): boolean;
/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export declare function addClass(element: Element, ...names: string[]): Element;
/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export declare function removeClass(element: Element, ...names: string[]): Element;
/**
 * Toggle one or more classes. Space-separated names are accepted, matching
 * `addClass`/`removeClass`: every token is toggled individually and the
 * result is true when every token is present afterwards.
 *
 * @param {Element} element
 * @param {string} name
 * @param {boolean} [force]
 * @returns {boolean}
 */
export declare function toggleClass(element: Element, name: string, force?: boolean): boolean;
