/**
 * Read a JSON payload embedded in the page, typically `<script type="application/json">`.
 *
 * Returns `undefined` when the element is missing or its content is blank, so absence
 * stays distinct from an explicit `null` payload. Invalid JSON throws a SyntaxError that
 * names the element, with the parser error as `cause`. The result is `unknown` on purpose:
 * validate it where its shape is known.
 *
 * @param {Element | null | undefined} element
 * @returns {unknown}
 */
export declare function readJsonScript(element: Element | null | undefined): unknown;
