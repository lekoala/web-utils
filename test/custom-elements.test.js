import assert from "node:assert/strict";
import test from "node:test";
import { defineCustomElement, upgradeProperties } from "../src/custom-elements.js";

test("defineCustomElement registers a free name", () => {
  const defined = new Map();
  const registry = {
    get: (name) => defined.get(name),
    define: (name, ctor) => defined.set(name, ctor),
  };
  const ctor = class {};
  assert.equal(defineCustomElement("x-el", ctor, registry), true);
  assert.equal(defined.get("x-el"), ctor);
});

test("defineCustomElement skips an already-defined name", () => {
  const ctor = class {};
  const registry = { get: () => ctor, define: () => {} };
  assert.equal(defineCustomElement("x-el", class {}, registry), false);
});

test("defineCustomElement returns false without a registry", () => {
  assert.equal(defineCustomElement("x-el", class {}, undefined), false);
});

test("upgradeProperties replays own assignments through setters in list order", () => {
  const calls = [];
  const prototype = {
    set first(value) {
      calls.push(["first", value]);
    },
    set second(value) {
      calls.push(["second", value]);
    },
    set inherited(value) {
      calls.push(["inherited", value]);
    },
  };
  const element = { second: false, first: undefined };
  Object.setPrototypeOf(element, prototype);

  upgradeProperties(element, ["missing", "inherited", "first", "second", "first"]);

  assert.deepEqual(calls, [
    ["first", undefined],
    ["second", false],
  ]);
  assert.deepEqual(Object.keys(element), []);
});
