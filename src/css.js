import { bracketClose, decodeCss, scanCss } from "./css/scanner.js";

const STRUCTURAL = new Set(["{", "}", ";"]);
const COMMENT_BOUNDARY = new Set(["{", "}", ";", ":", ","]);

/**
 * Minify CSS by removing comments and layout whitespace. Keep a short comment
 * where removing it could join tokens, and copy custom property values as written.
 * @param {string} css
 * @returns {string}
 */
export function minifyCss(css) {
  const bom = css.startsWith("\uFEFF") ? "\uFEFF" : "";
  let output = bom;
  /** @type {import("./css/scanner.js").Token | undefined} */
  let previous;
  /** @type {string[]} */
  const brackets = [];
  let nested = 0;
  let customDepth = -1;
  let customName = false;
  let charset = false;
  let space = false;
  let comment = false;

  for (const token of scanCss(css)) {
    const { kind, text } = token;
    if (kind === "invalid") return css;

    if (!previous && kind === "at" && decodeCss(text).toLowerCase() === "@charset") {
      // The encoding declaration has a byte-level format, including its position.
      output = css.slice(0, token.end);
      charset = true;
      previous = token;
      continue;
    }

    const expected = brackets.at(-1);
    const endsCustom = brackets.length === customDepth && (text === ";" || text === expected);
    const inCustom = customDepth >= 0;
    // Whitespace after a removed comment can become part of a hex escape.
    const escapedSpace = space && comment && previous?.text.includes("\\");
    if (charset || (inCustom && !endsCustom) || (kind === "comment" && text.startsWith("/*!"))) {
      if (!charset && !inCustom && space && previous) output += escapedSpace ? "/**/ " : " ";
      output += text;
      space = comment = false;
      if (text === ";") charset = false;
      if (kind !== "space" && kind !== "comment") previous = token;
    } else if (kind === "space") {
      space = true;
      continue;
    } else if (kind === "comment") {
      if (!space) comment = true;
      continue;
    } else {
      const layout = nested === 0 && (STRUCTURAL.has(text) || STRUCTURAL.has(previous?.text ?? ""));
      if (
        (escapedSpace && !layout) ||
        (comment && !space && previous && !COMMENT_BOUNDARY.has(previous.text) && !COMMENT_BOUNDARY.has(text))
      ) {
        output += "/**/";
      }
      if (space && previous && !layout) output += " ";
      output += text;
      space = comment = false;

      if (endsCustom) customDepth = -1;
      if (text === ":" && customName) customDepth = brackets.length;
      const declarationStart = expected === "}" && STRUCTURAL.has(previous?.text ?? "");
      const conditionStart = expected === ")" && previous && bracketClose(previous) === ")";
      customName = Boolean(
        (declarationStart || conditionStart) && kind === "name" && decodeCss(text).startsWith("--"),
      );
      previous = token;
    }

    const close = bracketClose(token);
    if (close) {
      brackets.push(close);
      if (close !== "}") nested++;
    } else if (text === expected) {
      brackets.pop();
      if (expected !== "}") nested--;
    }
  }

  // An incomplete rule can use its final whitespace as part of a value.
  return brackets.length === 0 && !charset ? output : css;
}
