/**
 * Define a custom element only when the registry is available and the name is free.
 * Importing this module is SSR-safe.
 *
 * @param {string} name
 * @param {CustomElementConstructor} ctor
 * @param {CustomElementRegistry | undefined} [registry]
 * @returns {boolean} true when a definition was registered
 */
export function defineCustomElement(name, ctor, registry = globalThis.customElements) {
  if (!registry || registry.get(name)) return false;
  registry.define(name, ctor);
  return true;
}

/**
 * Replay own properties assigned before definition through their prototype
 * setters. Call when the element is ready to accept the listed properties.
 *
 * @param {HTMLElement} element
 * @param {readonly string[]} properties
 */
export function upgradeProperties(element, properties) {
  for (const property of properties) {
    // biome-ignore lint/suspicious/noPrototypeBuiltins: Safari 15.0–15.3 lack Object.hasOwn.
    if (!Object.prototype.hasOwnProperty.call(element, property)) continue;
    const value = Reflect.get(element, property);
    if (Reflect.deleteProperty(element, property)) Reflect.set(element, property, value);
  }
}
