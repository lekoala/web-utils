import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { on } from "@lekoala/web-utils/dom/events";
import { html } from "@lekoala/web-utils/dom/html";
import { readJsonScript } from "@lekoala/web-utils/dom/json";
import { qs } from "@lekoala/web-utils/dom/query";
import { onFormReset } from "@lekoala/web-utils/form";
import { debounce } from "@lekoala/web-utils/timing";

test("documented package subpaths resolve through exports", () => {
  assert.equal(typeof debounce, "function");
  assert.equal(typeof onFormReset, "function");
  assert.equal(typeof on, "function");
  assert.equal(typeof qs, "function");
  assert.equal(typeof html, "function");
  assert.equal(typeof html.one, "function");
  assert.equal(typeof html.element, "function");
  assert.equal(typeof html.safe, "function");
  assert.equal(typeof html.safe.one, "function");
  assert.equal(typeof readJsonScript, "function");
});

test("every subpath in the exports map resolves and ships its files", async () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  for (const [subpath, entry] of Object.entries(pkg.exports)) {
    if (subpath === "./package.json") continue;
    const mod = await import(`@lekoala/web-utils${subpath.slice(1)}`);
    assert.ok(Object.keys(mod).length > 0, subpath);
    for (const file of [entry.import, entry.types]) {
      assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${subpath}: ${file}`);
    }
  }
});

test("the package intentionally has no root barrel", async () => {
  await assert.rejects(import("@lekoala/web-utils"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
});
