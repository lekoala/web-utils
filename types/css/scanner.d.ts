/** @param {string} value */
export declare function decodeCss(value: string): string;
/**
 * Quoted URLs are functions in the CSS tokenizer. Keep simple calls opaque so
 * their content and whitespace can be copied verbatim by both consumers.
 * @param {string} source
 * @param {number} open
 */
declare function readUrl(source: string, open: number): {
    start: number;
    end: number;
    close: number;
    quoted: boolean;
} | null;
export type Token = {
    kind: string;
    text: string;
    start: number;
    end: number;
    url?: NonNullable<ReturnType<typeof readUrl>>;
};
/** @typedef {{ kind: string, text: string, start: number, end: number, url?: NonNullable<ReturnType<typeof readUrl>> }} Token */
/** @param {string} source @returns {Generator<Token>} */
export declare function scanCss(source: string): Generator<Token>;
/** @param {Token} token */
export declare function bracketClose(token: Token): "" | ")" | "]" | "}";
export {};
