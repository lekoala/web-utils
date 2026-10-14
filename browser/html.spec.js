import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Serve the real ES modules without a server or third-party network requests.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "https://web-utils.test") {
      if (url.pathname === "/") {
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html><head><link rel="icon" href="data:,"></head><body></body></html>',
        });
      }
      if (["/src/dom/html.js", "/src/dom/html-safe.js"].includes(url.pathname)) {
        return route.fulfill({
          contentType: "text/javascript",
          path: fileURLToPath(new URL(`..${url.pathname}`, import.meta.url)),
        });
      }
    }
    return route.abort();
  });
  await page.goto("https://web-utils.test/");
});

test("safe presentation composes text and copied DOM in the active document", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    const text = '<img src=x onerror="window.executed=true">';
    const node = html.safe.one`<article class="card"><h2>${text}</h2>
      <ul>${[1, 2].map((n) => html.safe`<li>${n}</li>`)}</ul>
      <a href="/help">Help</a></article>`;
    const detached = node.parentNode === null;
    document.body.append(node);
    return {
      text: node.querySelector("h2").textContent,
      items: node.querySelectorAll("li").length,
      image: !!node.querySelector("img"),
      href: node.querySelector("a").getAttribute("href"),
      activeDocument: node.ownerDocument === document && node.ownerDocument.defaultView === window,
      detached,
    };
  });
  expect(result).toEqual({
    text: '<img src=x onerror="window.executed=true">',
    items: 2,
    image: false,
    href: "https://web-utils.test/help",
    activeDocument: true,
    detached: true,
  });
});

test("safe rejects active markup before constructors, scripts or resources run", async ({ page }) => {
  const unwantedRequests = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("https://web-utils.test/src/")) unwantedRequests.push(request.url());
  });
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    let constructors = 0;
    customElements.define(
      "safe-probe",
      class extends HTMLElement {
        constructor() {
          super();
          constructors++;
        }
      },
    );
    // Customized built-ins are supported by Chromium/Firefox, but not WebKit.
    try {
      customElements.define(
        "safe-paragraph",
        class extends HTMLParagraphElement {
          constructor() {
            super();
            constructors++;
          }
        },
        { extends: "p" },
      );
    } catch {
      // The same `is` attribute is rejected independently of registry support.
    }
    window.executed = false;
    const markup = [
      "<safe-probe></safe-probe>",
      '<p is="safe-probe">x</p>',
      '<p is="safe-paragraph">x</p>',
      "<script>window.executed=true</script>",
      "<svg><script>window.executed=true</script></svg>",
      "<math><style>body{color:red}</style></math>",
      '<iframe src="https://attacker.invalid/"></iframe>',
      '<img src="https://attacker.invalid/" onerror="window.executed=true">',
      '<object data="https://attacker.invalid/"></object>',
      '<link rel="stylesheet" href="https://attacker.invalid/">',
      '<meta http-equiv="refresh" content="0;url=https://attacker.invalid/">',
      '<base href="https://attacker.invalid/">',
      '<template><svg onload="window.executed=true"></svg></template>',
      '<div style="background:url(https://attacker.invalid/)">x</div>',
      '<form action="https://attacker.invalid/"><input name="x"></form>',
      '<a href="java&#x09;script:window.executed=true">x</a>',
      '<a href="data:text/html,x">x</a>',
      '<div id="location">x</div>',
    ];
    const rejected = markup.map((source) => {
      try {
        document.body.append(html.safe([source]));
        return false;
      } catch (error) {
        return error instanceof TypeError;
      }
    });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { rejected, constructors, executed: window.executed };
  });
  expect(result.rejected).not.toContain(false);
  expect(result.constructors).toBe(0);
  expect(result.executed).toBe(false);
  expect(unwantedRequests).toEqual([]);
});

test("safe recursively validates DOM holes and strips listeners and shadow DOM", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    let calls = 0;
    const original = document.createElement("span");
    original.textContent = "light";
    original.onclick = () => calls++;
    original.addEventListener("click", () => calls++);
    original.attachShadow({ mode: "closed", clonable: true }).innerHTML =
      "<style>:host { --unsafe-shadow: present; }</style><slot></slot>";
    const copy = html.safe.one`${original}`;
    document.body.append(copy);
    copy.click();
    const rejected = [];
    for (const source of [
      html`<div><svg><a href="javascript:alert(1)">x</a></svg></div>`,
      html`<div><iframe></iframe></div>`,
      html`<span onclick="alert(1)">x</span>`,
    ]) {
      try {
        html.safe`${["ok", [source]]}`;
        rejected.push(false);
      } catch {
        rejected.push(true);
      }
    }
    return {
      calls,
      copied: copy !== original,
      text: copy.textContent,
      shadow: !!copy.shadowRoot || !!getComputedStyle(copy).getPropertyValue("--unsafe-shadow"),
      rejected,
    };
  });
  expect(result).toEqual({
    calls: 0,
    copied: true,
    text: "light",
    shadow: false,
    rejected: [true, true, true],
  });
});

test("safe validates each reuse and copies iframe nodes and live collections", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    const iframe = document.createElement("iframe");
    document.body.append(iframe);
    const source = iframe.contentDocument.createElement("div");
    source.innerHTML = "<b>1</b><b>2</b><b>3</b><b>4</b>";
    const copy = html.safe.one`${source}`;
    const collection = html.safe.one`<div>${source.children}</div>`;
    const reused = html.safe`<span>ok</span>`;
    reused.firstChild.setAttribute("onclick", "alert(1)");
    let rejected = false;
    try {
      html.safe`${reused}`;
    } catch {
      rejected = true;
    }
    return {
      currentRealm: copy instanceof HTMLElement,
      sourceCount: source.children.length,
      copyCount: collection.children.length,
      rejected,
    };
  });
  expect(result).toEqual({ currentRealm: true, sourceCount: 4, copyCount: 4, rejected: true });
});

test("safe copies 10000 DOM levels and still rejects unsafe leaves", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    const root = document.createElement("div");
    let leaf = root;
    for (let index = 0; index < 10000; index++) {
      const child = document.createElement("div");
      leaf.append(child);
      leaf = child;
    }
    leaf.append("deep", document.createComment("between"));
    const edit = document.createElement("ins");
    edit.setAttribute("datetime", "2026-10-14");
    edit.textContent = "edit";
    leaf.append(edit, "end");
    const copy = html.safe.one`${root}`;
    let cursor = copy;
    let depth = 0;
    while (cursor.firstElementChild?.localName === "div") {
      cursor = cursor.firstElementChild;
      depth++;
    }
    leaf.append(document.createElement("iframe"));
    let rejection = "";
    try {
      html.safe`${root}`;
    } catch (error) {
      rejection = error.message;
    }
    return {
      depth,
      copied: copy !== root,
      parent: copy.parentNode,
      children: Array.from(cursor.childNodes, (node) => [node.nodeType, node.textContent]),
      datetime: cursor.querySelector("ins").getAttribute("datetime"),
      rejection,
    };
  });
  expect(result).toEqual({
    depth: 10000,
    copied: true,
    parent: null,
    children: [
      [3, "deep"],
      [8, "between"],
      [1, "edit"],
      [3, "end"],
    ],
    datetime: "2026-10-14",
    rejection: "html.safe rejects element <iframe>",
  });
});

test("original html rejects foreign script/style holes and upgrades registered elements", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { html } = await import("/src/dom/html.js");
    const rejected = [];
    for (const tag of [html, html.one]) {
      for (const markup of [
        "<svg><script>HOLE</script></svg>",
        "<svg><style>HOLE</style></svg>",
        "<math><style>HOLE</style></math>",
      ]) {
        try {
          tag(markup.split("HOLE"), "window.executed=true");
          rejected.push(false);
        } catch {
          rejected.push(true);
        }
      }
    }
    class Probe extends HTMLElement {
      set value(value) {
        this.setAttribute("data-value", String(value));
      }
    }
    customElements.define("regular-probe", Probe);
    const node = html.one`<regular-probe></regular-probe>`;
    node.value = 5;
    const source = document.createElement("div");
    source.innerHTML = "<b>1</b><b>2</b><b>3</b><b>4</b>";
    const moved = html.one`<div>${source.childNodes}</div>`;
    return {
      rejected,
      upgraded: node instanceof Probe,
      activeDocument: node.ownerDocument === document && node.ownerDocument.defaultView === window,
      value: node.getAttribute("data-value"),
      shadowed: Object.hasOwn(node, "value"),
      moved: moved.children.length,
      remaining: source.children.length,
    };
  });
  expect(result).toEqual({
    rejected: [true, true, true, true, true, true],
    upgraded: true,
    activeDocument: true,
    value: "5",
    shadowed: false,
    moved: 4,
    remaining: 0,
  });
});
