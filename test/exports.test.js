import assert from "node:assert/strict";
import test from "node:test";
import { on } from "@lekoala/web-utils/dom/events";
import { html } from "@lekoala/web-utils/dom/html";
import { readJsonScript } from "@lekoala/web-utils/dom/json";
import { qs } from "@lekoala/web-utils/dom/query";
import { debounce } from "@lekoala/web-utils/timing";

test("documented package subpaths resolve through exports", () => {
  assert.equal(typeof debounce, "function");
  assert.equal(typeof on, "function");
  assert.equal(typeof qs, "function");
  assert.equal(typeof html, "function");
  assert.equal(typeof html.one, "function");
  assert.equal(typeof html.element, "function");
  assert.equal(typeof html.safe, "function");
  assert.equal(typeof html.safe.one, "function");
  assert.equal(typeof readJsonScript, "function");
});

test("the package intentionally has no root barrel", async () => {
  await assert.rejects(import("@lekoala/web-utils"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
});
