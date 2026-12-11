import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test("upgradeProperties replays assignments when a real custom element is defined", async ({ page }) => {
  await page.route("https://web-utils.test/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><upgrade-probe></upgrade-probe>" }),
  );
  await page.route("https://web-utils.test/custom-elements.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      path: fileURLToPath(new URL("../src/custom-elements.js", import.meta.url)),
    }),
  );
  await page.goto("https://web-utils.test/");

  const result = await page.evaluate(async () => {
    const { defineCustomElement, upgradeProperties } = await import("/custom-elements.js");
    const values = [];
    const element = document.querySelector("upgrade-probe");
    element.options = { enabled: false };

    class UpgradeProbe extends HTMLElement {
      constructor() {
        super();
        upgradeProperties(this, ["options"]);
      }

      set options(value) {
        values.push(value);
      }
    }

    // Exercise the compatibility path on engines that also have Object.hasOwn.
    const hasOwn = Object.getOwnPropertyDescriptor(Object, "hasOwn");
    Reflect.deleteProperty(Object, "hasOwn");
    try {
      return {
        registered: defineCustomElement("upgrade-probe", UpgradeProbe),
        upgraded: element instanceof UpgradeProbe,
        values,
      };
    } finally {
      if (hasOwn) Object.defineProperty(Object, "hasOwn", hasOwn);
    }
  });

  expect(result).toEqual({ registered: true, upgraded: true, values: [{ enabled: false }] });
});
