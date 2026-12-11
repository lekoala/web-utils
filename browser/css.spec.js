import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { minifyCss } from "@lekoala/web-utils/css";
import { bundleCss } from "@lekoala/web-utils/css/bundle";
import { expect, test } from "@playwright/test";

test("minification preserves selector and value token boundaries", async ({ page }) => {
  const css = String.raw`
    .paren\74/**/ .child {
      display: block;
      width: calc(3px + 2px);
      --unit: 5/**/px;
      --blank:   ;
      --color: red;
      color: var(--color, blue);
      border: solid var(--unit);
      &::after { content: "a  /* b */\""; }
    }
  `;
  await page.setContent('<div class="parent"><div class="child"></div></div>');
  const readStyles = async (text) =>
    page.evaluate((stylesheet) => {
      const style = document.createElement("style");
      style.textContent = stylesheet;
      document.head.append(style);
      const child = document.querySelector(".child");
      const values = getComputedStyle(child);
      const result = {
        width: values.width,
        color: values.color,
        border: values.borderTopWidth,
        unit: values.getPropertyValue("--unit"),
        blank: values.getPropertyValue("--blank"),
        content: getComputedStyle(child, "::after").content,
      };
      style.remove();
      return result;
    }, text);
  const original = await readStyles(css);
  expect(original).toMatchObject({ width: "5px", color: "rgb(255, 0, 0)", border: "0px" });
  expect(await readStyles(minifyCss(css))).toEqual(original);
});

test("layer imports retain their cascade and a leading external import", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "web-utils-css-browser-"));
  const sheets = {
    "entry.css": `@layer reset, theme;
      @import "/external.css";
      @import "theme.css" layer(theme);
      @import "anonymous.css" layer;
      @layer reset { .probe { color: blue; } }`,
    "theme.css": "<!-- .probe { color: red; } -->",
    "anonymous.css": ".probe { margin-left: 7px; }",
    "external.css": ".probe { padding-left: 3px; }",
  };
  try {
    await Promise.all(Object.entries(sheets).map(([name, text]) => writeFile(join(directory, name), text)));
    const bundled = await bundleCss(join(directory, "entry.css"), { minify: true });

    await page.route("https://css.test/**", async (route) => {
      const name = basename(new URL(route.request().url()).pathname);
      if (name.endsWith(".html")) {
        const href = name === "source.html" ? "entry.css" : "bundled.css";
        await route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><link rel="stylesheet" href="${href}"><p class="probe">Text</p>`,
        });
      } else {
        const body = name === "bundled.css" ? bundled : sheets[name];
        await route.fulfill({ contentType: "text/css", body, status: body ? 200 : 404 });
      }
    });

    const styles = async (path) => {
      await page.goto(`https://css.test/${path}.html`);
      return page.locator(".probe").evaluate((probe) => {
        const { color, marginLeft, paddingLeft } = getComputedStyle(probe);
        return { color, marginLeft, paddingLeft };
      });
    };
    const source = await styles("source");
    expect(source).toEqual({ color: "rgb(255, 0, 0)", marginLeft: "7px", paddingLeft: "3px" });
    expect(await styles("bundle")).toEqual(source);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
