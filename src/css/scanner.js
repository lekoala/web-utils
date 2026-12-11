const SPACE = /[ \t\r\n\f]/;
const NEWLINE = /[\r\n\f]/;
const NAME = /[\w\u0080-\uFFFF\0-]/;
const HEX = /[\da-f]/i;
const NUMBER = /[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?/iy;

/** @param {string} char */
function isSpace(char) {
  return SPACE.test(char);
}

/** @param {string} source @param {number} start */
function skipSpace(source, start) {
  while (isSpace(source[start] ?? "")) start++;
  return start;
}

/** @param {string} source @param {number} start */
function nextCharacter(source, start) {
  return start + (source[start] === "\r" && source[start + 1] === "\n" ? 2 : 1);
}

// A hex escape consumes up to six digits and one optional whitespace character.
/** @param {string} source @param {number} start */
function escapeEnd(source, start) {
  let end = start + 1;
  while (end <= start + 6 && HEX.test(source[end] ?? "")) end++;
  if (end === start + 1 || isSpace(source[end] ?? "")) return nextCharacter(source, end);
  return end;
}

/** @param {string} value */
export function decodeCss(value) {
  return value.replace(/\0|\\(?:([\da-f]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|.)?)/gis, (_, hex, char) => {
    if (!hex) return char === undefined || char === "\0" ? "\uFFFD" : NEWLINE.test(char) ? "" : char;
    const code = Number.parseInt(hex, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
      ? "\uFFFD"
      : String.fromCodePoint(code);
  });
}

/** @param {string} source @param {number} start */
function validEscape(source, start) {
  return source[start] === "\\" && !NEWLINE.test(source[start + 1] ?? "");
}

/** @param {string} source @param {number} start */
function nameEnd(source, start) {
  let end = start;
  while (end < source.length) {
    if (NAME.test(source[end])) end++;
    else if (validEscape(source, end)) end = escapeEnd(source, end);
    else break;
  }
  return Math.min(end, source.length);
}

/** @param {string} source @param {number} start */
function stringEnd(source, start) {
  for (let end = start + 1; end < source.length; end++) {
    if (source[end] === source[start]) return end + 1;
    if (NEWLINE.test(source[end])) break;
    if (source[end] === "\\") end = escapeEnd(source, end) - 1;
  }
  return -1;
}

/** @param {string} source @param {number} start */
function commentEnd(source, start) {
  const close = source.indexOf("*/", start + 2);
  return close < 0 ? -1 : close + 2;
}

/**
 * Quoted URLs are functions in the CSS tokenizer. Keep simple calls opaque so
 * their content and whitespace can be copied verbatim by both consumers.
 * @param {string} source
 * @param {number} open
 */
function readUrl(source, open) {
  const start = skipSpace(source, open + 1);
  if (source[start] === '"' || source[start] === "'") {
    const end = stringEnd(source, start);
    if (end < 0) return null;
    let close = skipSpace(source, end);
    while (source.startsWith("/*", close)) {
      const after = commentEnd(source, close);
      if (after < 0) return null;
      close = skipSpace(source, after);
    }
    return source[close] === ")" ? { start: start + 1, end: end - 1, close, quoted: true } : null;
  }

  let end = start;
  while (end < source.length && source[end] !== ")" && !isSpace(source[end])) {
    const code = source.charCodeAt(end);
    if (validEscape(source, end)) end = escapeEnd(source, end);
    else if (/["'(\\]/.test(source[end]) || (code > 0 && code < 32) || code === 127) return null;
    else end++;
  }
  const close = skipSpace(source, end);
  return source[close] === ")" ? { start, end, close, quoted: false } : null;
}

/** @typedef {{ kind: string, text: string, start: number, end: number, url?: NonNullable<ReturnType<typeof readUrl>> }} Token */

/** @param {string} source @returns {Generator<Token>} */
export function* scanCss(source) {
  let end = source.startsWith("\uFEFF") ? 1 : 0;
  while (end < source.length) {
    const start = end;
    const char = source[start];
    let kind = "punctuation";
    /** @type {Token["url"]} */
    let url;
    end++;

    if (isSpace(char)) {
      kind = "space";
      end = skipSpace(source, end);
    } else if (source.startsWith("/*", start)) {
      kind = "comment";
      end = commentEnd(source, start);
    } else if (char === '"' || char === "'") {
      kind = "string";
      end = stringEnd(source, start);
    } else if (source.startsWith("<!--", start) || source.startsWith("-->", start)) {
      kind = "html-comment";
      end = start + (char === "<" ? 4 : 3);
    } else {
      NUMBER.lastIndex = start;
      const number = NUMBER.exec(source);
      if (number) {
        kind = "number";
        end = nameEnd(source, NUMBER.lastIndex);
        if (end === NUMBER.lastIndex && source[end] === "%") end++;
      } else {
        const prefixed = char === "#" || char === "@";
        const name = nameEnd(source, start + Number(prefixed));
        if (name > start + Number(prefixed)) {
          kind = char === "@" ? "at" : char === "#" ? "hash" : "name";
          end = name;
          if (!prefixed && source[end] === "(") {
            const value = source.slice(start, end);
            kind = "function";
            if ((value.includes("\\") ? decodeCss(value) : value).toLowerCase() === "url") {
              const call = readUrl(source, end);
              if (call) {
                url = call;
                kind = "url";
                end = call.close;
              } else if (!/["']/.test(source[skipSpace(source, end + 1)] ?? "")) {
                // A bad unquoted URL has its own recovery rules. Leave the input alone.
                end = -2;
              }
            }
            end++;
          }
        } else if (char === "\\") {
          end = -1;
        }
      }
    }

    if (end < 0) {
      yield { kind: "invalid", text: source.slice(start), start, end: source.length };
      return;
    }
    yield { kind, text: source.slice(start, end), start, end, url };
  }
}

/** @param {Token} token */
export function bracketClose(token) {
  if (token.kind === "function" || token.text === "(") return ")";
  if (token.text === "[") return "]";
  if (token.text === "{") return "}";
  return "";
}
