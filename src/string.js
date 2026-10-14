/**
 * Convert words separated by any run of non-letter/non-number characters to
 * lower camel case. Unicode letters and combining marks are kept
 * (`café-bar` → `caféBar`), including decomposed input (`e` + U+0301).
 *
 * The input is lowercased first (which can itself produce combining marks,
 * e.g. `İ` → `i` + U+0307) and then NFC-normalized, so both precomposed and
 * decomposed text keep their accents instead of losing them.
 *
 * A trailing separator with no following letter is preserved.
 *
 * @example
 * camelize("foo-bar"); // "fooBar"
 * camelize("foo_bar"); // "fooBar"
 * camelize("foo.bar"); // "fooBar"
 * camelize("URL value"); // "urlValue"
 * camelize("hello-"); // "hello-"
 * camelize("café-bar"); // "caféBar"
 *
 * @param {string} value
 * @returns {string}
 */
export function camelize(value) {
  return value
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M}]+(.)/gu, (_match, chr) => chr.toUpperCase());
}

/**
 * Convert `-` followed by a lowercase letter or digit to camel case.
 * Uppercase after a dash, `_`, or `.` are left untouched.
 *
 * @example
 * dashToCamel("foo-bar"); // "fooBar"
 * dashToCamel("foo-BAR"); // "foo-BAR"
 * dashToCamel("foo_bar"); // "foo_bar"
 *
 * @param {string} value
 * @returns {string}
 */
export function dashToCamel(value) {
  return value.replace(/-([a-z0-9])/g, (_match, chr) => chr.toUpperCase());
}

/**
 * Convert camel case to dash case.
 * A `-` is inserted before each uppercase letter preceded by a lowercase letter or
 * digit, then the whole string is lowercased. Leading acronyms are not split.
 *
 * @example
 * camelToDash("fooBar"); // "foo-bar"
 * camelToDash("fooBAR"); // "foo-bar"
 * camelToDash("URLValue"); // "urlvalue"
 *
 * @param {string} value
 * @returns {string}
 */
export function camelToDash(value) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/**
 * Replace {key} placeholders with values from a flat object.
 * Unknown placeholders are preserved by default.
 *
 * @param {string} template
 * @param {Record<string, unknown>} values
 * @param {{ missing?: "keep" | "empty" }} [options]
 * @returns {string}
 */
export function interpolate(template, values, options = {}) {
  const missing = options.missing ?? "keep";
  return template.replace(/\{([^{}]+)\}/g, (placeholder, key) => {
    if (!Object.hasOwn(values, key)) return missing === "empty" ? "" : placeholder;
    return String(values[key] ?? "");
  });
}

/**
 * Remove combining diacritic marks while keeping the rest of the string.
 * Only combining marks (`\p{M}`) that are diacritics are removed, so
 * standalone ASCII characters such as `^`, `` ` `` and `·` are preserved.
 * The result is recomposed to NFC so precomposed text (e.g. hangul) keeps
 * its original code-unit length.
 *
 * Note: characters like `ł`, `ß` and `ø` have no decomposition and are kept
 * as-is by design.
 *
 * @param {string} value
 * @returns {string}
 */
export function stripDiacritics(value) {
  return value
    .normalize("NFD")
    .replace(/(?=\p{Diacritic})\p{M}/gu, "")
    .normalize("NFC");
}

/**
 * @param {string} value
 * @returns {string}
 */
export function slugify(value) {
  return stripDiacritics(value)
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}
