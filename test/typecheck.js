// Type-level contract, checked by `bun run typecheck` (jsconfig "files") and never
// executed: the return types below are runtime guarantees, not casts, so they are API.
import { html } from "../src/dom/html.js";
import { readJsonScript } from "../src/dom/json.js";

export function typeContract() {
  /** @type {HTMLElement} */
  const element = html.element`<span></span>`;
  element.dataset.state = "ok";

  /** @type {HTMLElement} */
  const safe = html.safe.one`<span></span>`;
  safe.dataset.state = "ok";
  /** @type {DocumentFragment} */
  const safeFragment = html.safe`<span>${"text"}</span>`;

  // @ts-expect-error html.one stays honestly typed as Element (it accepts <svg> roots)
  /** @type {HTMLElement} */ const one = html.one`<span></span>`;

  const payload = readJsonScript(document.querySelector("#payload"));
  // @ts-expect-error the payload is unknown until the consumer validates it
  payload.length;

  return [element, one, safe, safeFragment];
}
