// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Gives a statically rendered `<mapcairn-map>` the options an attribute cannot
 * hold. The server writes them as JSON in a `data-options` attribute; this
 * module sets each as a property once the element is defined, and again after
 * every enhanced navigation, which does not run a module script a second time.
 */
const SELECTOR = "mapcairn-map[data-options]";

async function applyOptions() {
  await customElements.whenDefined("mapcairn-map");
  for (const element of document.querySelectorAll(SELECTOR)) {
    const json = element.dataset.options;
    if (element.dataset.applied === json) {
      continue;
    }
    Object.assign(element, JSON.parse(json));
    element.dataset.applied = json;
  }
}

void applyOptions();
window.Blazor?.addEventListener("enhancedload", () => void applyOptions());
