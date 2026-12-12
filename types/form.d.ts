/**
 * @typedef {{ id: number }} ResetAttempt
 * @typedef {{ id: number, accepted: boolean }} ResetAttemptResult
 * @typedef {{ accepted: boolean, attempts: ResetAttemptResult[] }} ResetSettlement
 * @typedef {{
 *   onStart?: (attempt: ResetAttempt) => void,
 *   signal?: AbortSignal,
 * }} FormResetOptions
 */
export type ResetAttempt = {
    id: number;
};
export type ResetAttemptResult = {
    id: number;
    accepted: boolean;
};
export type ResetSettlement = {
    accepted: boolean;
    attempts: ResetAttemptResult[];
};
export type FormResetOptions = {
    onStart?: (attempt: ResetAttempt) => void;
    signal?: AbortSignal;
};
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
export declare function onFormReset(form: HTMLFormElement | (() => HTMLFormElement | null), onSettle: (settlement: ResetSettlement) => void, { onStart, signal }?: FormResetOptions): () => void;
/**
 * Convert FormData to a plain object while preserving duplicate keys as arrays.
 *
 * @param {FormData} formData
 * @returns {Record<string, FormDataEntryValue | FormDataEntryValue[]>}
 */
export declare function formDataToObject(formData: FormData): Record<string, FormDataEntryValue | FormDataEntryValue[]>;
