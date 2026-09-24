import assert from "node:assert/strict";
import test from "node:test";
import { readJsonScript } from "../src/dom/json.js";

/**
 * @param {string | null} textContent
 * @param {string} [id]
 */
function script(textContent, id = "") {
  return { textContent, id, localName: "script" };
}

test("readJsonScript parses the element text content", () => {
  assert.deepEqual(readJsonScript(script(' [{"id":"a"}] ')), [{ id: "a" }]);
  assert.equal(readJsonScript(script("null")), null, "an explicit null payload is kept");
});

test("readJsonScript returns undefined for a missing element or blank content", () => {
  assert.equal(readJsonScript(null), undefined);
  assert.equal(readJsonScript(undefined), undefined);
  assert.equal(readJsonScript(script("  \n ")), undefined);
  assert.equal(readJsonScript(script(null)), undefined);
});

test("readJsonScript names the element on invalid JSON and keeps the cause", () => {
  assert.throws(
    () => readJsonScript(script("{nope", "agenda-events")),
    (error) =>
      error instanceof SyntaxError &&
      error.message === "Invalid JSON payload in <script#agenda-events>" &&
      error.cause instanceof SyntaxError,
  );
  assert.throws(() => readJsonScript(script("[")), /Invalid JSON payload in <script>$/);
});
