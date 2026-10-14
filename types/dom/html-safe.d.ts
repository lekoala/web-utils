/**
 * Rebuild only allowed light DOM. Never clone/import an input element into the
 * live document: doing so can upgrade custom elements or preserve active state.
 * Reconstruction also discards listeners, JS properties and shadow trees.
 * The explicit stack avoids consuming the JS call stack for deeply nested DOM.
 *
 * @internal Shared with html.js; not a supported package entry point.
 *
 * @param {Node} node
 * @param {Document} target
 * @param {string} baseURL
 * @returns {Node}
 */
export declare function copySafeNode(node: Node, target: Document, baseURL: string): Node;
