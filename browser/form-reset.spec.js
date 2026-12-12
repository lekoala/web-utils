import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

/*
 * Native reset timing, as exercised below on Chromium, Firefox and WebKit:
 *
 * - `reset` is dispatched at the form, cancelable, before the browser restores
 *   the controls; the default action runs after every listener.
 * - A later listener, or an ancestor bubble listener, can still cancel. A
 *   microtask queued from an earlier listener is therefore not a reliable
 *   settlement boundary; a task is.
 * - `reset` is not composed: a form inside a shadow root is observed through
 *   its own reference, not through the document.
 * - Native restoration dispatches no `input` or `change`.
 * - The event fires even when the restored value equals the current one.
 */

const MODULE = fileURLToPath(new URL("../src/form.js", import.meta.url));

async function mount(page, body) {
  await page.route("https://web-utils.test/", (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html>${body}` }),
  );
  await page.route("https://web-utils.test/form.js", (route) =>
    route.fulfill({ contentType: "text/javascript", path: MODULE }),
  );
  await page.goto("https://web-utils.test/");
}

async function settle(page) {
  await page.waitForFunction(() => window.__reset?.settled === true);
  return page.evaluate(() => window.__reset);
}

const FORM = `<form id="form"><input name="a" value="default"><button id="clear" type="reset">Reset</button></form>`;

test("an accepted programmatic reset starts before restoration and settles after", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    const log = { startValues: [], settleValues: [], attrs: [] };
    onFormReset(
      form,
      (settlement) => {
        log.settlement = settlement;
        log.settleValues.push(input.value);
        log.attrs.push(input.getAttribute("value"));
        log.settled = true;
      },
      {
        onStart: () => log.startValues.push(input.value),
      },
    );
    form.reset();
    window.__reset = log;
    return "scheduled";
  });

  expect(result).toBe("scheduled");
  const log = await settle(page);
  expect(log.startValues).toEqual(["typed"]);
  expect(log.settleValues).toEqual(["default"]);
  expect(log.attrs).toEqual(["default"]);
  expect(log.settlement).toEqual({ accepted: true, attempts: [{ id: 1, accepted: true }] });
});

test("a later listener cancels an accepted-looking reset", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    const log = { starts: 0, settleValues: [] };
    onFormReset(
      form,
      (settlement) => {
        log.settlement = settlement;
        log.settleValues.push(input.value);
        log.settled = true;
      },
      { onStart: () => log.starts++ },
    );
    // Registered after the observer: it must still decide the outcome.
    form.addEventListener("reset", (event) => event.preventDefault());
    form.reset();
    window.__reset = log;
    return "scheduled";
  });

  expect(result).toBe("scheduled");
  const log = await settle(page);
  expect(log.starts).toBe(1);
  expect(log.settleValues).toEqual(["typed"]);
  expect(log.settlement).toEqual({ accepted: false, attempts: [{ id: 1, accepted: false }] });
});

test("capture observes the attempt before an earlier application listener writes", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    let revision = 0;
    const log = { startRevisions: [], settleRevision: null, valueAtSettle: null };
    // Registered before the observer: capture must still run first.
    form.addEventListener("reset", () => {
      revision++;
      input.value = "app";
    });
    window.__reset = log;
    onFormReset(
      form,
      () => {
        log.settleRevision = revision;
        log.valueAtSettle = input.value;
        log.settled = true;
      },
      { onStart: () => log.startRevisions.push(revision) },
    );
    form.reset();
    return "scheduled";
  });

  expect(result).toBe("scheduled");
  const log = await settle(page);
  // onStart saw the attempt before the application write: the write is newer.
  expect(log.startRevisions).toEqual([0]);
  expect(log.settleRevision).toBe(1);
  // The native algorithm still restores its default after every listener; the
  // consumer's revision is what lets it re-assert the newer write.
  expect(log.valueAtSettle).toBe("default");
});

test("a real reset button restores and settles", async ({ page }) => {
  await mount(page, FORM);
  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    window.__reset = { settleValues: [], settled: false };
    onFormReset(form, (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.settleValues.push(input.value);
      window.__reset.settled = true;
    });
  });

  await page.click("#clear");
  const log = await settle(page);
  expect(log.settleValues).toEqual(["default"]);
  expect(log.settlement.accepted).toBe(true);
});

test("a real reset button activation cancelled by a later listener keeps the value", async ({ page }) => {
  await mount(page, FORM);
  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    window.__reset = { settled: false };
    onFormReset(form, (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.value = input.value;
      window.__reset.settled = true;
    });
    form.addEventListener("reset", (event) => event.preventDefault());
  });

  await page.click("#clear");
  const log = await settle(page);
  expect(log.value).toBe("typed");
  expect(log.settlement.accepted).toBe(false);
});

test("an ancestor listener cancels the reset", async ({ page }) => {
  await mount(page, `<div id="scope">${FORM}</div>`);

  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    document.getElementById("scope").addEventListener("reset", (event) => event.preventDefault());
    window.__reset = { settled: false };
    onFormReset(form, (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.settled = true;
    });
    form.reset();
  });

  const log = await settle(page);
  expect(log.settlement).toEqual({ accepted: false, attempts: [{ id: 1, accepted: false }] });
});

test("a reset that restores the same value still notifies", async ({ page }) => {
  await mount(page, FORM);

  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    window.__reset = { settled: false };
    onFormReset(document.getElementById("form"), (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.settled = true;
    });
    document.getElementById("form").reset();
  });

  const log = await settle(page);
  expect(log.settlement).toEqual({ accepted: true, attempts: [{ id: 1, accepted: true }] });
});

test("native restoration dispatches no input or change", async ({ page }) => {
  await mount(page, FORM);

  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    let events = 0;
    form.addEventListener("input", () => events++);
    form.addEventListener("change", () => events++);
    window.__reset = { settled: false };
    onFormReset(form, (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.events = events;
      window.__reset.settled = true;
    });
    form.reset();
  });

  const log = await settle(page);
  expect(log.settlement.accepted).toBe(true);
  expect(log.events).toBe(0);
});

test("an open shadow root form is observed and does not leak to the document", async ({ page }) => {
  await mount(page, `<div id="host"></div>`);

  await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const shadow = document.getElementById("host").attachShadow({ mode: "open" });
    shadow.innerHTML = '<form><input name="a" value="default"><button type="reset">Reset</button></form>';
    const form = shadow.querySelector("form");
    form.elements.a.value = "typed";
    let documentResets = 0;
    document.addEventListener("reset", () => documentResets++, { once: true });
    window.__reset = { settled: false };
    onFormReset(form, (settlement) => {
      window.__reset.settlement = settlement;
      window.__reset.documentResets = documentResets;
      window.__reset.settled = true;
    });
    shadow.querySelector("button").click();
  });

  const log = await settle(page);
  expect(log.settlement.accepted).toBe(true);
  expect(log.documentResets).toBe(0);
});

test("a form in a closed shadow root is observed through its reference", async ({ page }) => {
  await mount(page, `<div id="host"></div>`);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const shadow = document.getElementById("host").attachShadow({ mode: "closed" });
    shadow.innerHTML = '<form><input name="a" value="default"></form>';
    const form = shadow.querySelector("form");
    const input = form.elements.a;
    input.value = "typed";

    return new Promise((resolve) => {
      onFormReset(form, (settlement) => resolve({ settlement, value: input.value }));
      form.reset();
    });
  });

  expect(result).toEqual({
    settlement: { accepted: true, attempts: [{ id: 1, accepted: true }] },
    value: "default",
  });
});

test("multiple forms settle independently", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const first = document.getElementById("form");
    const second = first.cloneNode(true);
    second.id = "other";
    first.after(second);
    const log = { first: [], second: [] };
    onFormReset(first, (settlement) => log.first.push(settlement));
    onFormReset(second, (settlement) => log.second.push(settlement));

    first.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    log.afterFirst = { first: log.first.length, second: log.second.length };
    second.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result.afterFirst).toEqual({ first: 1, second: 0 });
  expect(result.first).toHaveLength(1);
  expect(result.second).toHaveLength(1);
});

test("a form resolver observes a form assigned after subscription", async ({ page }) => {
  await mount(
    page,
    `<input id="control" name="a" value="typed"><form id="other"><input name="b" value="x"></form>`,
  );

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const control = document.getElementById("control");
    const log = { settlements: [] };
    onFormReset(
      () => control.form,
      (settlement) => log.settlements.push(settlement),
    );

    const form = document.createElement("form");
    document.body.append(form);
    form.append(control);
    control.value = "typed";
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Another form's reset must not reach the resolver.
    document.getElementById("other").reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result.settlements).toEqual([{ accepted: true, attempts: [{ id: 1, accepted: true }] }]);
});

test("multiple consumers on the same form each settle", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const log = [];
    const first = onFormReset(form, (settlement) => log.push({ consumer: "first", settlement }));
    const second = onFormReset(form, (settlement) => log.push({ consumer: "second", settlement }));
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    first();
    second();
    return log;
  });

  expect(result).toHaveLength(2);
  expect(result.map((entry) => entry.consumer)).toEqual(["first", "second"]);
  for (const entry of result) {
    expect(entry.settlement).toEqual({ accepted: true, attempts: [{ id: 1, accepted: true }] });
  }
});

test("aborting before, during and after the event drops the settlement", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const log = { before: 0, during: 0, pending: 0 };

    const before = new AbortController();
    before.abort();
    onFormReset(form, () => log.before++, { signal: before.signal });
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const during = new AbortController();
    onFormReset(form, () => log.during++, {
      signal: during.signal,
      onStart: () => during.abort(),
    });
    form.reset();

    const pending = new AbortController();
    onFormReset(form, () => log.pending++, { signal: pending.signal });
    form.reset();
    queueMicrotask(() => pending.abort());

    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result).toEqual({ before: 0, during: 0, pending: 0 });
});

test("two accepted resets in one task settle once with both attempts", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    form.elements.a.value = "typed";
    const log = { starts: 0, settlements: [] };
    onFormReset(form, (settlement) => log.settlements.push(settlement), {
      onStart: () => log.starts++,
    });
    form.reset();
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result.starts).toBe(2);
  expect(result.settlements).toEqual([
    {
      accepted: true,
      attempts: [
        { id: 1, accepted: true },
        { id: 2, accepted: true },
      ],
    },
  ]);
});

test("overlapping resets settle once with every attempt in order", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    let resets = 0;
    // Cancel the second attempt only.
    form.addEventListener("reset", (event) => {
      resets++;
      if (resets === 2) event.preventDefault();
    });
    const log = { starts: [], settlements: [] };
    onFormReset(
      form,
      (settlement) => {
        log.settlements.push(settlement);
        log.value = input.value;
      },
      { onStart: (attempt) => log.starts.push(attempt.id) },
    );

    form.reset();
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result.starts).toEqual([1, 2]);
  expect(result.settlements).toEqual([
    {
      accepted: true,
      attempts: [
        { id: 1, accepted: true },
        { id: 2, accepted: false },
      ],
    },
  ]);
  expect(result.value).toBe("default");
});

test("cancel then accept, and two cancellations, keep their attempts", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;

    const run = (cancelIndexes) =>
      new Promise((resolve) => {
        input.value = "typed";
        let resets = 0;
        const onReset = (event) => {
          resets++;
          if (cancelIndexes.includes(resets)) event.preventDefault();
        };
        form.addEventListener("reset", onReset);
        onFormReset(form, (settlement) => {
          form.removeEventListener("reset", onReset);
          resolve({ settlement, value: input.value });
        });
        form.reset();
        form.reset();
      });

    return {
      cancelThenAccept: await run([1]),
      bothCancelled: await run([1, 2]),
    };
  });

  expect(result.cancelThenAccept.settlement).toEqual({
    accepted: true,
    attempts: [
      { id: 1, accepted: false },
      { id: 2, accepted: true },
    ],
  });
  expect(result.cancelThenAccept.value).toBe("default");
  expect(result.bothCancelled.settlement).toEqual({
    accepted: false,
    attempts: [
      { id: 1, accepted: false },
      { id: 2, accepted: false },
    ],
  });
  expect(result.bothCancelled.value).toBe("typed");
});

test("a microtask runs before settlement, inside the unresolved window", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    form.elements.a.value = "typed";
    const log = [];
    onFormReset(form, () => log.push("settle"), {
      onStart: () => {
        log.push("start");
        queueMicrotask(() => log.push("microtask"));
      },
    });
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return log;
  });

  expect(result).toEqual(["start", "microtask", "settle"]);
});

test("attempt ids let a consumer keep a newer application write", async ({ page }) => {
  await mount(page, FORM);

  const result = await page.evaluate(async () => {
    const { onFormReset } = await import("/form.js");
    const form = document.getElementById("form");
    const input = form.elements.a;
    input.value = "typed";
    let revision = 0;
    const revisions = new Map();
    let resets = 0;
    form.addEventListener("reset", (event) => {
      resets++;
      if (resets === 2) event.preventDefault();
    });

    const settled = new Promise((resolve) => {
      onFormReset(
        form,
        ({ accepted, attempts }) => {
          const lastAccepted = attempts.findLast((attempt) => attempt.accepted);
          const kept = lastAccepted ? revision !== revisions.get(lastAccepted.id) : false;
          resolve({ accepted, kept, value: input.value });
        },
        {
          onStart: (attempt) => revisions.set(attempt.id, revision),
        },
      );
    });

    form.reset();
    // A newer application write before a cancelled second attempt.
    input.value = "app";
    revision++;
    form.reset();
    return settled;
  });

  expect(result.accepted).toBe(true);
  expect(result.kept).toBe(true);
  expect(result.value).toBe("app");
});
