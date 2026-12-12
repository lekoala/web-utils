import { statSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, parse, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { minifyCss } from "../css.js";
import { bracketClose, decodeCss, scanCss } from "./scanner.js";

const EXTERNAL = /^(?:[a-z][a-z\d+.-]*:|[/\\])/i;
const CHARSET = /^@charset "([^"]*)";/;
const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** @typedef {import("./scanner.js").Token} Token */
/** @typedef {{ tokens: Token[], end: number, block: boolean, terminated: boolean }} Rule */
/** @typedef {{ base: string, importsOpen: boolean, hasExternal: boolean, merged: boolean, allowExternalImports: boolean, validateUrl?: UrlValidator }} Bundle */
/** @typedef {{ file: string, url: string, target: string }} UrlReference */
/**
 * Called synchronously for every relative url() before rebasing. Throw to
 * reject the reference; a promise is refused because the scanner cannot await.
 * @typedef {(reference: UrlReference) => void} UrlValidator
 */

/** @param {Token} token */
function atRule(token) {
  return token.kind === "at" ? decodeCss(token.text).toLowerCase() : "";
}

/** @param {Token} token */
function trivia(token) {
  return token.kind === "space" || token.kind === "comment";
}

/**
 * Find top-level rule boundaries without interpreting selectors or declarations.
 * @param {string} css
 * @param {string} file
 * @returns {Generator<Rule>}
 */
function* rules(css, file) {
  /** @type {Token[]} */
  let tokens = [];
  /** @type {string[]} */
  const brackets = [];
  let block = false;

  for (const token of scanCss(css)) {
    if (token.kind === "invalid") throw new Error(`Invalid CSS token in ${file} at offset ${token.start}`);
    if (!tokens.length && trivia(token)) continue;
    if (!tokens.length && token.kind === "html-comment") {
      yield { tokens: [token], end: token.end, block: false, terminated: true };
      continue;
    }
    tokens.push(token);
    const close = bracketClose(token);
    if (close) {
      if (close === "}" && !brackets.length) block = true;
      brackets.push(close);
    } else if (token.text === brackets.at(-1)) {
      brackets.pop();
    } else if (token.text === "]" || token.text === ")" || token.text === "}") {
      throw new Error(`Unmatched CSS delimiter in ${file} at offset ${token.start}`);
    }

    if (!brackets.length && (token.text === ";" || block)) {
      yield { tokens, end: token.end, block, terminated: true };
      tokens = [];
      block = false;
    }
  }

  if (brackets.length) throw new Error(`Unclosed CSS block or function in ${file}`);
  if (tokens.length) yield { tokens, end: css.length, block, terminated: false };
}

/** @param {Token} token @param {string} css */
function urlValue(token, css) {
  const url = token.url;
  const value = url ? css.slice(url.start, url.end) : token.text.slice(1, -1);
  const decoded = decodeCss(value).replace(/[\t\r\n]/g, "");
  let start = 0;
  let end = decoded.length;
  while (decoded.charCodeAt(start) <= 32) start++;
  while (end > start && decoded.charCodeAt(end - 1) <= 32) end--;
  return decoded.slice(start, end);
}

/** @param {string} specifier @param {string} file */
function resolveImport(specifier, file) {
  const failure = `Cannot resolve CSS @import "${specifier}" from ${file}`;
  if (!specifier || /[?#]/.test(specifier)) throw new Error(failure);
  try {
    const local = fileURLToPath(new URL(specifier, pathToFileURL(file)));
    if (statSync(local, { throwIfNoEntry: false })?.isFile()) return local;
    if (!/^(?:\.{1,2})(?:[/\\]|$)/.test(specifier)) {
      const target = createRequire(pathToFileURL(file)).resolve(specifier);
      if (isAbsolute(target)) return target;
    }
  } catch (cause) {
    throw new Error(failure, { cause });
  }
  throw new Error(failure);
}

/**
 * @param {Token[]} tokens
 * @param {string} css
 * @param {string} file
 */
function importLayer(tokens, css, file) {
  if (!tokens.length) return null;
  const [first, ...name] = tokens;
  if (first.kind === "name" && decodeCss(first.text).toLowerCase() === "layer" && !name.length) return "";
  if (
    first.kind === "function" &&
    decodeCss(first.text.slice(0, -1)).toLowerCase() === "layer" &&
    name.pop()?.text === ")" &&
    name.length % 2 === 1 &&
    name.every((token, index) => (index % 2 ? token.text === "." : token.kind === "name"))
  ) {
    // The emitted @layer rule requires adjacent dots and names.
    const spelling = name.map((token) => token.text).join("");
    if (spelling === css.slice(name[0].start, name.at(-1)?.end)) return spelling;
  }
  throw new Error(`Unsupported CSS @import modifiers in ${file}`);
}

/** @param {string} value @param {string} file @param {string} base */
function rebaseRelativeUrl(value, file, base) {
  if (dirname(file) === base && !value.startsWith("?")) return null;
  if (parse(file).root.toLowerCase() !== parse(base).root.toLowerCase()) {
    throw new Error(`Cannot rebase relative CSS url() from ${file} to ${base}`);
  }
  const target = new URL(value, pathToFileURL(file));
  const directory = pathToFileURL(base.endsWith(sep) ? base : base + sep);
  const from = directory.pathname.split("/").slice(0, -1);
  const to = target.pathname.split("/");
  let shared = 0;
  while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared++;
  const path = "../".repeat(from.length - shared) + to.slice(shared).join("/");
  const suffix = target.href.search(/[?#]/);
  const prefix = !path || path.startsWith("/") || /^[^/]*:/.test(path) ? "./" : "";
  return prefix + path + (suffix < 0 ? "" : target.href.slice(suffix));
}

/**
 * Validate before any rebase decision: an unchanged spelling still references
 * the source stylesheet's directory, so a policy cannot skip it.
 * @param {string} value @param {string} file @param {UrlValidator} validate
 */
function validateRelativeUrl(value, file, validate) {
  const target = new URL(value, pathToFileURL(file));
  let path;
  try {
    path = fileURLToPath(target);
  } catch (cause) {
    throw new Error(`Cannot resolve relative CSS url() ${value} from ${file}`, { cause });
  }
  // The caller decides about query-only references, which resolve here to the
  // stylesheet itself.
  const result = /** @type {void | PromiseLike<unknown>} */ (validate({ file, url: value, target: path }));
  // A validator is a policy check, not a hook: the scanner is synchronous and
  // cannot await. A rejected promise would otherwise surface as an unhandled
  // rejection after the bundle has already been returned.
  if (result && typeof result.then === "function") {
    Promise.resolve(result).catch(() => {});
    throw new TypeError(`validateUrl must be synchronous in ${file}`);
  }
}

/** @param {string} css @param {Rule} rule @param {string} file @param {Bundle} bundle */
function renderRule(css, rule, file, { base, merged, validateUrl }) {
  const moved = dirname(file) !== base;
  const checkCustomUrls = moved || merged;
  let output = "";
  let cursor = rule.tokens[0].start;
  /** @type {string[]} */
  const brackets = [];
  let startsDeclaration = false;
  let candidate = "";
  let customName = "";
  let customDepth = 0;
  for (const token of rule.tokens) {
    if (trivia(token)) continue;
    const { kind, text } = token;
    const functionName = kind === "function" ? decodeCss(text.slice(0, -1)).toLowerCase() : "";
    const expected = brackets.at(-1);
    // Direct string arguments are images. The MIME type string lives inside type().
    const imageSetUrl = kind === "string" && expected === "image-set";
    if (brackets.length === customDepth && (text === ";" || text === "}")) customName = "";
    if (candidate && text === ":") {
      customName = candidate;
      customDepth = brackets.length;
    }
    candidate =
      !customName && startsDeclaration && expected === "}" && kind === "name" ? decodeCss(text) : "";
    if (!candidate.startsWith("--")) candidate = "";

    const close = bracketClose(token);
    if (close)
      brackets.push(
        functionName === "image-set" || functionName === "-webkit-image-set" ? "image-set" : close,
      );
    else if (text === (expected === "image-set" ? ")" : expected)) brackets.pop();
    startsDeclaration = text === "{" || text === "}" || text === ";";

    const url = token.url;
    if (!url && !imageSetUrl) {
      if ((moved || (customName && checkCustomUrls)) && functionName === "url") {
        throw new Error(`Unsupported CSS url() syntax in ${file} at offset ${token.start}`);
      }
      continue;
    }
    const original = urlValue(token, css);
    if (!original || EXTERNAL.test(original) || original.startsWith("#")) continue;
    if (validateUrl) validateRelativeUrl(original, file, validateUrl);
    // An untyped custom property's URL resolves where the value is used, which
    // can be a different stylesheet from the declaration.
    if (customName && (checkCustomUrls || original.startsWith("?"))) {
      const syntax = imageSetUrl ? "image-set() URL" : "url()";
      throw new Error(
        `Relative CSS ${syntax} in custom property ${customName} cannot be bundled in ${file}: ${original}`,
      );
    }
    const value = rebaseRelativeUrl(original, file, base);
    if (value === null) continue;

    // Replace just the argument, retaining the author's function spelling and
    // any trailing comments. Quotes also cover rebased paths with parentheses.
    const start = url?.start ?? token.start + 1;
    const end = url?.end ?? token.end - 1;
    const quoted = url?.quoted ?? true;
    const quote = quoted ? css[start - 1] : '"';
    const escaped = value.replaceAll("\\", "\\\\").replaceAll(quote, `\\${quote}`);
    output += css.slice(cursor, start) + (quoted ? escaped : `${quote}${escaped}${quote}`);
    cursor = end;
  }
  return output + css.slice(cursor, rule.end);
}

/** @param {string} file @param {string[]} stack @param {Bundle} bundle */
async function inlineFile(file, stack, bundle) {
  const identity = await realpath(file).catch((cause) => {
    throw new Error(`Cannot resolve CSS stylesheet ${file}`, { cause });
  });
  if (stack.includes(identity)) {
    throw new Error(`Circular CSS import: ${[...stack, identity].join(" -> ")}`);
  }
  const entry = stack.length === 0;
  const nextStack = [...stack, identity];
  const bytes = await readFile(file).catch((cause) => {
    throw new Error(`Cannot read CSS stylesheet ${file}`, { cause });
  });
  let source;
  try {
    source = UTF8.decode(bytes);
  } catch (cause) {
    throw new Error(`Invalid UTF-8 in CSS stylesheet ${file}`, { cause });
  }
  const bom = source.startsWith("\uFEFF") ? 1 : 0;
  const charset = source.slice(bom).match(CHARSET);
  if (charset && charset[1].toLowerCase() !== "utf-8") {
    throw new Error(`Unsupported CSS encoding in ${file}: ${charset[1]}`);
  }
  const offset = bom + (charset?.[0].length ?? 0);
  const css = source.slice(offset);
  let output = entry ? source.slice(0, offset) : "";
  let cursor = 0;
  let importsOpen = true;
  let hasImport = false;

  for (const rule of rules(css, file)) {
    const first = rule.tokens[0];
    const at = atRule(first);
    output += css.slice(cursor, first.start);
    cursor = rule.end;

    if (first.kind === "html-comment") {
      // These legacy delimiters are only ignored at the top level. An
      // imported sheet may end up inside an @layer block.
      output += entry ? first.text : "\n";
      continue;
    }

    if (at === "@import") {
      if (!importsOpen) throw new Error(`CSS @import follows another rule in ${file}`);
      hasImport = true;
      const [, target, ...trailer] = rule.tokens.filter((token) => !trivia(token));
      if (rule.terminated) trailer.pop();
      if (rule.block || !target || (target.kind !== "string" && target.kind !== "url")) {
        throw new Error(`Unsupported CSS @import syntax in ${file} at offset ${first.start}`);
      }
      const specifier = urlValue(target, css);
      if (EXTERNAL.test(specifier)) {
        if (!bundle.allowExternalImports) {
          throw new Error(`External CSS @import is not allowed in ${file}: ${specifier}`);
        }
        if (!bundle.importsOpen) {
          throw new Error(`External CSS @import cannot stay in cascade order in ${file}: ${specifier}`);
        }
        bundle.hasExternal = true;
        output += css.slice(first.start, cursor) + (rule.terminated ? "" : ";");
        continue;
      }

      const layer = importLayer(trailer, css, file);
      bundle.merged = true;
      if (layer !== null) bundle.importsOpen = false;
      const child = await inlineFile(resolveImport(specifier, file), nextStack, bundle);
      output += layer === null ? `\n${child}\n` : `@layer${layer ? ` ${layer}` : ""} {\n${child}\n}\n`;
      continue;
    }

    if (at === "@charset" || (at === "@namespace" && bundle.merged)) {
      throw new Error(`Cannot bundle CSS ${at} in ${file}`);
    }
    const layerOrder = at === "@layer" && !rule.block;
    if (!layerOrder || hasImport) importsOpen = false;
    if (!layerOrder || bundle.hasExternal) bundle.importsOpen = false;
    if (!rule.terminated) throw new Error(`Unterminated CSS rule in ${file} at offset ${first.start}`);
    // A namespace URI is a literal identifier, even when written as url().
    output += at === "@namespace" ? css.slice(first.start, cursor) : renderRule(css, rule, file, bundle);
  }

  return output + css.slice(cursor);
}

/**
 * Inline local CSS imports and return the resulting stylesheet as a string.
 * @param {string} entry File to bundle.
 * @param {{ minify?: boolean, outDir?: string, allowExternalImports?: boolean, validateUrl?: UrlValidator }} [options]
 * @returns {Promise<string>}
 */
export async function bundleCss(
  entry,
  { minify = false, outDir, allowExternalImports = true, validateUrl } = {},
) {
  const file = resolve(entry);
  const css = await inlineFile(file, [], {
    base: outDir === undefined ? dirname(file) : resolve(outDir),
    importsOpen: true,
    hasExternal: false,
    merged: false,
    allowExternalImports,
    validateUrl,
  });
  return minify ? minifyCss(css) : css;
}
