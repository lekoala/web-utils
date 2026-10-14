export declare function qs<K extends keyof HTMLElementTagNameMap>(selector: K, root?: ParentNode): HTMLElementTagNameMap[K] | null;
export declare function qs(selector: string, root?: ParentNode): Element | null;
export declare function qsa<K extends keyof HTMLElementTagNameMap>(selector: K, root?: ParentNode): HTMLElementTagNameMap[K][];
export declare function qsa(selector: string, root?: ParentNode): Element[];
/**
 * Query an element by id. Shadow roots and document fragments expose
 * `getElementById` too, so any non-element parent node works as root —
 * useful inside web components.
 *
 * @param {string} id
 * @param {Document | ShadowRoot | DocumentFragment} [root]
 * @returns {HTMLElement | null}
 */
export declare function byId(id: string, root?: Document | ShadowRoot | DocumentFragment): HTMLElement | null;
