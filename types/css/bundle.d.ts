export type Token = import("./scanner.js").Token;
export type Rule = {
    tokens: Token[];
    end: number;
    block: boolean;
    terminated: boolean;
};
export type Bundle = {
    base: string;
    importsOpen: boolean;
    hasExternal: boolean;
    merged: boolean;
};
/**
 * Inline local CSS imports and return the resulting stylesheet as a string.
 * @param {string} entry File to bundle.
 * @param {{ minify?: boolean, outDir?: string }} [options]
 * @returns {Promise<string>}
 */
export declare function bundleCss(entry: string, { minify, outDir }?: {
    minify?: boolean;
    outDir?: string;
}): Promise<string>;
