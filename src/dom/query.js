/**
 * @template {keyof HTMLElementTagNameMap} K
 * @overload
 * @param {K} selector
 * @param {ParentNode} [root]
 * @returns {HTMLElementTagNameMap[K] | null}
 */
/**
 * @overload
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element | null}
 */
/**
 * Query one element. The tag-name overload keeps native element inference for qs("input").
 *
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element | null}
 */
export function qs(selector, root = document) {
  return root.querySelector(selector);
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @overload
 * @param {K} selector
 * @param {ParentNode} [root]
 * @returns {HTMLElementTagNameMap[K][]}
 */
/**
 * @overload
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element[]}
 */
/**
 * Query elements and return a real array.
 *
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element[]}
 */
export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/**
 * Query an element by id. Shadow roots and document fragments expose
 * `getElementById` too, so any non-element parent node works as root —
 * useful inside web components.
 *
 * @param {string} id
 * @param {Document | ShadowRoot | DocumentFragment} [root]
 * @returns {HTMLElement | null}
 */
export function byId(id, root = document) {
  return root.getElementById(id);
}
