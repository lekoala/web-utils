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
    allowExternalImports: boolean;
    validateUrl?: UrlValidator;
};
export type UrlReference = {
    file: string;
    url: string;
    target: string;
};
export type UrlValidator = (reference: UrlReference) => void;
/**
 * Inline local CSS imports and return the resulting stylesheet as a string.
 * @param {string} entry File to bundle.
 * @param {{ minify?: boolean, outDir?: string, allowExternalImports?: boolean, validateUrl?: UrlValidator }} [options]
 * @returns {Promise<string>}
 */
export declare function bundleCss(entry: string, { minify, outDir, allowExternalImports, validateUrl }?: {
    minify?: boolean;
    outDir?: string;
    allowExternalImports?: boolean;
    validateUrl?: UrlValidator;
}): Promise<string>;
