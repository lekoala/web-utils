import assert from "node:assert/strict";
import test from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "https://example.test/app/" });
const { html } = await import("../src/dom/html.js");

test("html.safe composes presentation markup and escapes dynamic strings", () => {
  const payload = '<img src=x onerror="alert(1)">';
  const fragment = html.safe`<article class="card" aria-label="Card">
    <h2>${payload}</h2><ul>${[1, 2].map((n) => html.safe`<li>${n}</li>`)}</ul>
    ${[null, false, undefined, ["end"]]}
  </article>`;
  assert.equal(fragment.ownerDocument, document);
  assert.equal(fragment.querySelector("h2").textContent, payload);
  assert.equal(fragment.querySelector("img"), null);
  assert.equal(fragment.querySelectorAll("li").length, 2);
  assert.equal(fragment.querySelector("article").getAttribute("aria-label"), "Card");
});

test("html.safe.one returns a single detached HTMLElement", () => {
  const root = html.safe.one` <!-- fine --> <strong>${"text"}</strong> `;
  assert.ok(root instanceof HTMLElement);
  assert.equal(root.parentNode, null);
  assert.throws(() => html.safe.one`<b></b><i></i>`, /exactly one root/);
  assert.throws(() => html.safe.one`&nbsp;<b></b>`, /exactly one root/);
});

test("html.safe preserves edit timestamps but rejects cite URLs", () => {
  const edits = html.safe`<p><del datetime="2026-10-13">old</del><ins datetime="2026-10-14">new</ins></p>`;
  assert.equal(edits.querySelector("del").getAttribute("datetime"), "2026-10-13");
  assert.equal(edits.querySelector("ins").getAttribute("datetime"), "2026-10-14");
  for (const tag of ["del", "ins"]) {
    const node = document.createElement(tag);
    node.setAttribute("datetime", "2026-10-14T10:00:00Z");
    assert.equal(html.safe.one`${node}`.getAttribute("datetime"), "2026-10-14T10:00:00Z");
    node.setAttribute("cite", "https://example.test/source");
    assert.throws(() => html.safe`${node}`, /rejects attribute "cite"/);
    assert.throws(
      () => html.safe([`<${tag} cite="https://example.test/source">edit</${tag}>`]),
      /rejects attribute "cite"/,
    );
  }
});

test("html.safe rejects static and interpolated active elements", () => {
  for (const tag of [
    "script",
    "style",
    "iframe",
    "svg",
    "math",
    "object",
    "embed",
    "img",
    "audio",
    "video",
    "source",
    "link",
    "meta",
    "base",
    "template",
    "noscript",
    "form",
    "input",
    "button",
    "x-widget",
  ]) {
    // Forward a fixed template shape to also test every rejected static tag.
    assert.throws(() => html.safe([`<${tag}></${tag}>`]), /html.safe rejects element/);
    assert.throws(() => html.safe`<div>${document.createElement(tag)}</div>`, /html.safe rejects element/);
  }
});

test("html.safe rejects non-allowlisted attributes, including namespace tricks", () => {
  for (const name of [
    "onclick",
    "onfocus",
    "style",
    "is",
    "id",
    "name",
    "data-action",
    "srcdoc",
    "xmlns",
    "target",
    "ping",
    "download",
    "tabindex",
  ]) {
    const element = document.createElement("a");
    element.setAttribute(name, "anything");
    assert.throws(() => html.safe`${element}`, /html.safe rejects attribute/);
    assert.throws(() => html.safe([`<a ${name}="anything">x</a>`]), /html.safe rejects attribute/);
  }
  const node = document.createElement("span");
  node.setAttributeNS("urn:unsafe", "x:title", "value");
  assert.throws(() => html.safe`${node}`, /html.safe rejects attribute/);
  const foreign = document.createElementNS("http://www.w3.org/2000/svg", "a");
  assert.throws(() => html.safe`${foreign}`, /html.safe rejects element/);
  assert.throws(() => html.safe`${document}`, /only accepts elements/);
});

test("html.safe validates parsed link URLs and fixes relative destinations", () => {
  const link = html.safe.one`<a href="../help?q=1&amp;x=2">Help</a>`;
  assert.equal(link.getAttribute("href"), "https://example.test/help?q=1&x=2");
  for (const value of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,x",
    "vbscript:x",
    "file:///x",
    "blob:https://example.test/x",
  ]) {
    const node = document.createElement("a");
    node.setAttribute("href", value);
    assert.throws(() => html.safe`${node}`, /HTTP\(S\) link/);
  }
  assert.throws(() => html.safe`<a href="java&#x73;cript:alert(1)">x</a>`, /HTTP\(S\) link/);
});

test("html.safe checks nested nodes even when assembled with regular html", () => {
  const unsafe = html`<div><span><iframe></iframe></span></div>`;
  assert.throws(() => html.safe`${["ok", [unsafe]]}`, /html.safe rejects element/);
  const safe = html.safe`<div>ok</div>`;
  safe.firstChild.setAttribute("onclick", "alert(1)");
  assert.throws(() => html.safe`${safe}`, /html.safe rejects attribute/);
});

test("html.safe copies nodes without listeners or property handlers", () => {
  let calls = 0;
  const original = document.createElement("span");
  original.textContent = "copy";
  original.onclick = () => calls++;
  original.addEventListener("click", () => calls++);
  original.secret = "not copied";
  const container = document.createElement("div");
  container.append(original);
  const copy = html.safe.one`${original}`;
  copy.click();
  assert.equal(calls, 0);
  assert.equal(copy.secret, undefined);
  assert.equal(copy.textContent, "copy");
  assert.equal(original.parentNode, container);
  assert.notEqual(copy, original);
});

test("html.safe copies live collections and repeated nodes without consuming them", () => {
  const source = document.createElement("div");
  source.innerHTML = "<b>1</b><b>2</b><b>3</b><b>4</b>";
  for (const collection of [source.children, source.childNodes]) {
    const root = html.safe.one`<div>${collection}</div>`;
    assert.equal(root.children.length, 4);
    assert.equal(source.children.length, 4);
  }
  const root = html.safe.one`<div>${source.firstChild}${source.firstChild}</div>`;
  assert.equal(root.textContent, "11");
});

test("html.safe keeps interpolation context checks and validates cached templates", () => {
  assert.throws(() => html.safe`<span title="${"x"}"></span>`, /only supported in child content/);
  const render = (tag, value) => tag`<div>${value}</div>`;
  const iframe = document.createElement("iframe");
  assert.equal(render(html, iframe).firstChild.firstChild, iframe);
  assert.throws(() => render(html.safe, iframe), /html.safe rejects element/);
  assert.equal(render(html.safe, "ok").textContent, "ok");
});

test.after(async () => {
  await GlobalRegistrator.unregister();
});
