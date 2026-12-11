/**
 * Minify CSS by removing comments and layout whitespace. Keep a short comment
 * where removing it could join tokens, and copy custom property values as written.
 * @param {string} css
 * @returns {string}
 */
export declare function minifyCss(css: string): string;
