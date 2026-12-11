/**
 * Split space-separated class names into individual tokens, like the
 * `class` attribute. Empty entries are ignored.
 *
 * @param {string[]} names
 * @returns {string[]}
 */
function splitClassTokens(names) {
  return names.flatMap((name) => String(name).split(/\s+/).filter(Boolean));
}

/**
 * Split strings into class tokens, discarding duplicates in order of first
 * appearance and ignoring non-string inputs.
 *
 * @param {...unknown} names
 * @returns {string[]}
 */
export function classTokens(...names) {
  return [...new Set(splitClassTokens(names.filter((name) => typeof name === "string")))];
}

/**
 * Test whether the element has every given class. Space-separated names are
 * accepted, matching `addClass`/`removeClass`.
 *
 * @param {Element} element
 * @param {string} name
 * @returns {boolean}
 */
export function hasClass(element, name) {
  const tokens = splitClassTokens([name]);
  return tokens.length > 0 && tokens.every((token) => element.classList.contains(token));
}

/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export function addClass(element, ...names) {
  element.classList.add(...splitClassTokens(names));
  return element;
}

/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export function removeClass(element, ...names) {
  element.classList.remove(...splitClassTokens(names));
  return element;
}

/**
 * Toggle one or more classes. Space-separated names are accepted, matching
 * `addClass`/`removeClass`: every token is toggled individually and the
 * result is true when every token is present afterwards.
 *
 * @param {Element} element
 * @param {string} name
 * @param {boolean} [force]
 * @returns {boolean}
 */
export function toggleClass(element, name, force) {
  const tokens = splitClassTokens([name]);
  for (const token of tokens) {
    if (force === undefined) element.classList.toggle(token);
    else element.classList.toggle(token, force);
  }
  return tokens.length > 0 && tokens.every((token) => element.classList.contains(token));
}
