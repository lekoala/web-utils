/**
 * Split space-separated class names into individual tokens, like the
 * `class` attribute. Empty entries are ignored.
 *
 * @param {string[]} names
 * @returns {string[]}
 */
function classTokens(names) {
  return names.flatMap((name) => String(name).split(/\s+/).filter(Boolean));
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
  const tokens = classTokens([name]);
  return tokens.length > 0 && tokens.every((token) => element.classList.contains(token));
}

/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export function addClass(element, ...names) {
  element.classList.add(...classTokens(names));
  return element;
}

/**
 * @param {Element} element
 * @param {...string} names
 * @returns {Element}
 */
export function removeClass(element, ...names) {
  element.classList.remove(...classTokens(names));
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
  const tokens = classTokens([name]);
  for (const token of tokens) {
    if (force === undefined) element.classList.toggle(token);
    else element.classList.toggle(token, force);
  }
  return tokens.length > 0 && tokens.every((token) => element.classList.contains(token));
}
