const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

// Deliberately limited to presentation. New platform features stay denied until
// explicitly reviewed; in particular there are no resource loaders or forms.
const ELEMENTS = new Set(
  (
    "a abbr address article aside b bdi bdo blockquote br caption code col colgroup " +
    "data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 " +
    "header hgroup hr i ins kbd li main mark nav ol p pre q rp rt ruby s samp section " +
    "small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr"
  ).split(" "),
);
const ATTRIBUTES = new Set(["class", "title", "lang", "dir", "hidden", "role"]);
/** @type {Record<string, readonly string[]>} */
const ELEMENT_ATTRIBUTES = {
  a: ["href"],
  col: ["span"],
  colgroup: ["span"],
  data: ["value"],
  del: ["datetime"],
  details: ["open"],
  ins: ["datetime"],
  li: ["value"],
  ol: ["start", "reversed", "type"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan", "scope", "abbr"],
  time: ["datetime"],
};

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
export function copySafeNode(node, target, baseURL) {
  const copy = copySafeShallowNode(node, target, baseURL);
  /** @type {Array<{ next: ChildNode | null, copy: Node }>} */
  const stack = [{ next: node.firstChild, copy }];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    const child = frame.next;
    if (!child) {
      stack.pop();
      continue;
    }
    frame.next = child.nextSibling;
    const childCopy = copySafeShallowNode(child, target, baseURL);
    frame.copy.appendChild(childCopy);
    if (child.firstChild) stack.push({ next: child.firstChild, copy: childCopy });
  }
  return copy;
}

/**
 * @param {Node} node
 * @param {Document} target
 * @param {string} baseURL
 * @returns {Node}
 */
function copySafeShallowNode(node, target, baseURL) {
  if (node.nodeType === Node.TEXT_NODE) return target.createTextNode(node.textContent ?? "");
  if (node.nodeType === Node.COMMENT_NODE) return target.createComment(node.textContent ?? "");

  /** @type {Element | DocumentFragment} */
  let copy;
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    copy = target.createDocumentFragment();
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    const element = /** @type {Element} */ (node);
    const tag = element.localName;
    if (element.namespaceURI !== HTML_NAMESPACE || !ELEMENTS.has(tag)) {
      throw new TypeError(`html.safe rejects element <${tag}>`);
    }
    copy = target.createElement(tag);
    for (const attribute of Array.from(element.attributes)) {
      const { name, namespaceURI } = attribute;
      if (
        namespaceURI !== null ||
        (!ATTRIBUTES.has(name) &&
          !/^aria-[a-z][a-z-]*$/.test(name) &&
          !ELEMENT_ATTRIBUTES[tag]?.includes(name))
      ) {
        throw new TypeError(`html.safe rejects attribute "${name}" on <${tag}>`);
      }
      let value = attribute.value;
      if (name === "href") {
        let url;
        try {
          url = new URL(value, baseURL);
        } catch {
          throw new TypeError("html.safe requires an HTTP(S) link");
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new TypeError("html.safe requires an HTTP(S) link");
        }
        // Resolve now so moving the result or changing <base> cannot change
        // the protocol/destination after validation.
        value = url.href;
      }
      copy.setAttribute(name, value);
    }
  } else {
    throw new TypeError("html.safe only accepts elements, text, comments and fragments");
  }

  return copy;
}
