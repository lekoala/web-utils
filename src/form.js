/**
 * @typedef {{ id: number }} ResetAttempt
 * @typedef {{ id: number, accepted: boolean }} ResetAttemptResult
 * @typedef {{ accepted: boolean, attempts: ResetAttemptResult[] }} ResetSettlement
 * @typedef {{
 *   onStart?: (attempt: ResetAttempt) => void,
 *   signal?: AbortSignal,
 * }} FormResetOptions
 */

/**
 * Observe a native form reset and report when its cancellation decision and
 * native restoration are final.
 *
 * A reset event is cancelable and runs before the browser restores the
 * controls. A later listener, or an ancestor one, can still cancel it, so the
 * outcome is read from a task queued during the event, after the native reset
 * algorithm has completed. `onStart` runs synchronously for every attempt so a
 * consumer can gate asynchronous work; `onSettle` runs once per deferred
 * window with every attempt it contains.
 *
 * Attempt ids are local to this subscription and increase in observation
 * order. They let a consumer tie its own state revision to the attempt that
 * caused it, and therefore preserve a newer application write over an older
 * accepted reset. The observer listens in the capture phase, so `onStart` runs
 * before a bubble listener registered earlier on the form can write a value:
 * that write is then observed as newer by the settlement.
 *
 * `form` may be a function resolving the current form. That mode observes
 * document-level resets, so a control enhanced before it is inserted into a
 * form still works; a form inside a shadow root must be passed by reference,
 * because reset events are not composed.
 *
 * @param {HTMLFormElement | (() => HTMLFormElement | null)} form
 * @param {(settlement: ResetSettlement) => void} onSettle
 * @param {FormResetOptions} [options]
 * @returns {() => void} Removes the listener and drops a pending settlement.
 */
export function onFormReset(form, onSettle, { onStart, signal } = {}) {
  const resolver = typeof form === "function";
  if (!resolver && (!form || typeof form.addEventListener !== "function")) {
    throw TypeError("onFormReset() requires a form element or a form resolver.");
  }
  if (resolver && typeof document === "undefined") {
    throw TypeError("onFormReset() requires a document to observe a resolved form.");
  }
  if (typeof onSettle !== "function") {
    throw TypeError("onFormReset() requires a settle callback.");
  }
  if (onStart !== undefined && typeof onStart !== "function") {
    throw TypeError("onFormReset() requires onStart to be a function.");
  }
  if (signal?.aborted) return () => {};

  const resolve = typeof form === "function" ? form : () => form;
  const direct = typeof form === "function" ? null : form;
  /** @type {EventTarget} */
  const target = direct ?? document;
  // Capture always: a listener registered earlier on the form must not write a
  // value before the attempt is observed, or that write would look older than
  // the reset and be overwritten by the settlement.
  const capture = true;

  let nextId = 0;
  /** @type {{ id: number, event: Event }[]} */
  let pending = [];
  /** @type {ReturnType<typeof setTimeout> | 0} */
  let timer = 0;
  let active = true;

  const settle = () => {
    timer = 0;
    if (!active || signal?.aborted) {
      pending = [];
      return;
    }
    const attempts = pending.map(({ id, event }) => ({
      id,
      accepted: !event.defaultPrevented,
    }));
    pending = [];
    onSettle({ accepted: attempts.some((attempt) => attempt.accepted), attempts });
  };

  /** @param {Event} event */
  const start = (event) => {
    if (resolver && event.target !== resolve()) return;
    const attempt = { id: ++nextId };
    pending.push({ id: attempt.id, event });
    // The timer is only a boundary: it must run after the event dispatch and
    // the native reset algorithm, which the microtask queue does not
    // guarantee.
    if (!timer) timer = setTimeout(settle, 0);
    onStart?.(attempt);
  };

  const stop = () => {
    if (!active) return;
    active = false;
    target.removeEventListener("reset", start, capture);
    signal?.removeEventListener("abort", stop);
    if (timer) clearTimeout(timer);
    timer = 0;
    pending = [];
  };

  target.addEventListener("reset", start, capture);
  signal?.addEventListener("abort", stop, { once: true });

  return stop;
}

/**
 * Convert FormData to a plain object while preserving duplicate keys as arrays.
 *
 * @param {FormData} formData
 * @returns {Record<string, FormDataEntryValue | FormDataEntryValue[]>}
 */
export function formDataToObject(formData) {
  /** @type {Record<string, FormDataEntryValue | FormDataEntryValue[]>} */
  const result = {};

  for (const [key, value] of formData) {
    if (!Object.hasOwn(result, key)) {
      Object.defineProperty(result, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      continue;
    }

    const current = result[key];
    result[key] = Array.isArray(current) ? [...current, value] : [current, value];
  }

  return result;
}
