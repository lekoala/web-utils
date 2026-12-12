import assert from "node:assert/strict";
import test from "node:test";
import { formDataToObject, onFormReset } from "../src/form.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("onFormReset validates its arguments", () => {
  assert.throws(() => onFormReset(null, () => {}), /requires a form element/);
  assert.throws(() => onFormReset(new EventTarget()), /requires a settle callback/);
  assert.throws(
    () => onFormReset(new EventTarget(), () => {}, { onStart: true }),
    /onStart to be a function/,
  );
});

test("onFormReset reports starts synchronously and one settlement per task", async () => {
  const form = new EventTarget();
  const starts = [];
  const settlements = [];
  onFormReset(form, (settlement) => settlements.push(settlement), {
    onStart: (attempt) => starts.push(attempt.id),
  });

  form.dispatchEvent(new Event("reset", { cancelable: true }));
  form.dispatchEvent(new Event("reset", { cancelable: true }));
  assert.deepEqual(starts, [1, 2]);
  assert.deepEqual(settlements, []);

  await tick();
  assert.deepEqual(settlements, [
    {
      accepted: true,
      attempts: [
        { id: 1, accepted: true },
        { id: 2, accepted: true },
      ],
    },
  ]);
});

test("onFormReset reads cancellation after every listener ran", async () => {
  const form = new EventTarget();
  const settlements = [];
  onFormReset(form, (settlement) => settlements.push(settlement));
  // The cancelling listener is registered after the observer on purpose.
  form.addEventListener("reset", (event) => event.preventDefault());
  form.dispatchEvent(new Event("reset", { cancelable: true }));

  await tick();
  assert.deepEqual(settlements, [{ accepted: false, attempts: [{ id: 1, accepted: false }] }]);
});

test("onFormReset can be aborted before or during settlement", async () => {
  const form = new EventTarget();
  const controller = new AbortController();
  const settlements = [];
  const cleanup = onFormReset(form, (settlement) => settlements.push(settlement), {
    signal: controller.signal,
  });

  controller.abort();
  form.dispatchEvent(new Event("reset", { cancelable: true }));
  cleanup();
  await tick();
  assert.deepEqual(settlements, []);

  const during = new AbortController();
  const duringSettlements = [];
  onFormReset(form, (settlement) => duringSettlements.push(settlement), {
    signal: during.signal,
    onStart: () => during.abort(),
  });
  form.dispatchEvent(new Event("reset", { cancelable: true }));
  await tick();
  assert.deepEqual(duringSettlements, []);
});

test("formDataToObject keeps scalars and turns duplicates into arrays", () => {
  const formData = new FormData();
  formData.append("name", "Ada");
  formData.append("tag", "a");
  formData.append("tag", "b");
  const result = formDataToObject(formData);
  assert.equal(result.name, "Ada");
  assert.deepEqual(result.tag, ["a", "b"]);
});

test("formDataToObject handles three or more duplicates", () => {
  const formData = new FormData();
  formData.append("tag", "a");
  formData.append("tag", "b");
  formData.append("tag", "c");
  assert.deepEqual(formDataToObject(formData).tag, ["a", "b", "c"]);
});

test("formDataToObject preserves __proto__ as an own property", () => {
  const formData = new FormData();
  formData.append("__proto__", "x");
  const result = formDataToObject(formData);
  assert.equal(Object.hasOwn(result, "__proto__"), true);
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
});
