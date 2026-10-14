import assert from "node:assert/strict";
import test from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost/", settings: { enableIframePageLoading: true } });

const { html } = await import("../src/dom/html.js");

test("html keeps dynamic values out of innerHTML", () => {
  const value = '<img src=x onerror="alert(1)">';
  const fragment = html`<strong>${value}</strong>`;
  const strong = fragment.firstElementChild;

  assert.equal(strong.textContent, value);
  assert.equal(strong.querySelector("img"), null);
});

test("html composes nodes, fragments and nested iterables", () => {
  const icon = document.createElement("i");
  icon.textContent = "*";
  const items = ["one", "two"];

  const fragment = html`
    <div>
      ${icon}
      ${items.map((item) => html`<span>${item}</span>`)}
      ${null}
      ${false}
    </div>
  `;

  const div = fragment.firstElementChild;
  assert.equal(div.querySelector("i"), icon);
  assert.deepEqual(
    [...div.querySelectorAll("span")].map((node) => node.textContent),
    ["one", "two"],
  );
});

test("html.one returns one element and ignores surrounding whitespace", () => {
  const button = html.one`
    <button>${"Save"}</button>
  `;

  assert.equal(button.localName, "button");
  assert.equal(button.textContent, "Save");
});

test("html.one keeps non-HTML roots valid", () => {
  assert.ok(html.one`<svg><circle r="1"></circle></svg>` instanceof Element);
});

test("html.element guarantees an HTMLElement root at runtime", () => {
  const box = html.element`<div>${"x"}</div>`;
  assert.ok(box instanceof HTMLElement);
  assert.equal(box.textContent, "x");
  assert.throws(() => html.element`<svg></svg>`, /HTML root element/);
  assert.throws(() => html.element`<b></b><i></i>`, /html.element expects exactly one root element/);
});

test("html.one rejects multiple roots and text roots", () => {
  assert.throws(() => html.one`<span>A</span><span>B</span>`, /exactly one root element/);
  assert.throws(() => html.one`hello <span>A</span>`, /exactly one root element/);
});

test("html rejects interpolations in attributes", () => {
  assert.throws(() => html`<div class="${"x"}"></div>`, /only supported in child content/);
});

test("html rejects interpolations in raw-text elements", () => {
  assert.throws(() => html`<style>${"body { color: red; }"}</style>`, /only supported in child content/);
});

test("html rejects holes in svg/math script and style sinks", () => {
  assert.throws(
    () => html`<svg><style>${"body { color: red; }"}</style></svg>`,
    /only supported in child content/,
  );
  assert.throws(() => html`<svg><script>${"alert(1)"}</script></svg>`, /only supported in child content/);
  assert.throws(
    () => html`<math><style>${"body { color: red; }"}</style></math>`,
    /only supported in child content/,
  );
});

test("html rejects holes in noscript for cross-browser consistency", () => {
  assert.throws(() => html`<noscript>${"x"}</noscript>`, /only supported in child content/);
});

test("html moves every node of a live collection", () => {
  const src = document.createElement("div");
  src.innerHTML = "<span>1</span><span>2</span><span>3</span><span>4</span>";
  const fragment = html`<div>${src.childNodes}</div>`;
  const div = fragment.firstElementChild;
  assert.equal(div.querySelectorAll("span").length, 4);
  assert.equal(src.childNodes.length, 0);
});

test("html adopts nodes into the live document", () => {
  const fragment = html`<div>${"x"}</div>`;
  assert.equal(fragment.ownerDocument, document);
  assert.equal(fragment.firstElementChild.ownerDocument, document);
});

test("html inserts nodes from another document as elements", () => {
  const other = document.implementation.createHTMLDocument("other");
  const el = other.createElement("b");
  el.textContent = "x";
  const fragment = html`<div>${el}</div>`;
  assert.equal(fragment.firstElementChild.querySelector("b")?.textContent, "x");
});

test("html keeps one copy of a node used in two holes", () => {
  const el = document.createElement("i");
  el.textContent = "*";
  const fragment = html`<div><span>${el}</span><span>${el}</span></div>`;
  assert.deepEqual(
    [...fragment.querySelectorAll("span")].map((node) => node.textContent),
    ["", "*"],
  );
});

test("html upgrades custom elements and honors pre-insertion setters", () => {
  class ProbeEl extends HTMLElement {
    set value(next) {
      this.setAttribute("data-value", String(next));
    }
  }
  customElements.define("audit-probe-el", ProbeEl);
  const el = html.one`<audit-probe-el></audit-probe-el>`;
  assert.equal(el.ownerDocument, document);
  el.value = 5;
  document.body.append(el);
  assert.equal(el.getAttribute("data-value"), "5");
  el.remove();
});

test("html rejects holes moved into a sink by upgrade reactions", () => {
  class ScriptSink extends HTMLElement {
    static get observedAttributes() {
      return ["sink"];
    }
    attributeChangedCallback() {
      const script = document.createElement("script");
      script.append(...this.childNodes);
      this.append(script);
    }
  }
  customElements.define("audit-script-sink", ScriptSink);
  assert.throws(
    () => html.one`<audit-script-sink sink>${"window.__auditExecuted = true"}</audit-script-sink>`,
    /only supported in child content/,
  );
});

test("html ignores static marker-like comments", () => {
  assert.throws(
    () => html`<div title="${"secret"}"><!--web-utils-hole:0--></div>`,
    /only supported in child content/,
  );
  const fragment = html`<!--web-utils-hole:0--><span>x</span>`;
  assert.equal(fragment.querySelector("span")?.textContent, "x");
});

test("html.one accepts a single root from another realm", () => {
  const iframe = document.createElement("iframe");
  document.body.append(iframe);
  const one = iframe.contentDocument.createElement("b");
  one.textContent = "x";
  const root = html.one`${one}`;
  assert.equal(root.localName, "b");
  assert.equal(root.textContent, "x");
  const two = iframe.contentDocument.createElement("b");
  two.textContent = "y";
  const htmlRoot = html.element`${two}`;
  assert.equal(htmlRoot.textContent, "y");
  iframe.remove();
});

test("html.one returns a detached root", () => {
  const button = html.one`<button>${"Save"}</button>`;
  assert.equal(button.parentNode, null);
});

test("html.one rejects non-breaking spaces as root text", () => {
  assert.throws(() => html.one`&nbsp;<b>x</b>`, /exactly one root element/);
  assert.throws(() => html.one`<b>x</b>${" "}`, /exactly one root element/);
});

test("html templates are reusable with different values", () => {
  function row(value) {
    return html.one`<span>${value}</span>`;
  }

  assert.equal(row("A").textContent, "A");
  assert.equal(row("B").textContent, "B");
});

test.after(async () => {
  await GlobalRegistrator.unregister();
});
