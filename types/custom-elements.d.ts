/**
 * Define a custom element only when the registry is available and the name is free.
 * Importing this module is SSR-safe.
 *
 * @param {string} name
 * @param {CustomElementConstructor} ctor
 * @param {CustomElementRegistry | undefined} [registry]
 * @returns {boolean} true when a definition was registered
 */
export declare function defineCustomElement(name: string, ctor: CustomElementConstructor, registry?: CustomElementRegistry | undefined): boolean;
/**
 * Replay own properties assigned before definition through their prototype
 * setters. Call when the element is ready to accept the listed properties.
 *
 * @param {HTMLElement} element
 * @param {readonly string[]} properties
 */
export declare function upgradeProperties(element: HTMLElement, properties: readonly string[]): void;
