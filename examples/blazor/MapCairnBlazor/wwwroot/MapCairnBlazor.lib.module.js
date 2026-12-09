// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * A JavaScript initializer: Blazor loads a module named after the app's
 * assembly and calls `afterWebStarted` once. It teaches Blazor the element's
 * events: each is registered under the element's own event name, and
 * `createEventArgs` returns plain data for the C# event argument class,
 * because the event's `detail` (an `Error` for `mapcairn-error`) does not
 * serialise.
 */
export function afterWebStarted(blazor) {
  blazor.registerCustomEventType("mapcairn-view-change", {
    createEventArgs: (event) => ({
      lat: event.detail.center.lat,
      lng: event.detail.center.lng,
      zoom: event.detail.zoom,
    }),
  });
  blazor.registerCustomEventType("mapcairn-click", {
    createEventArgs: (event) => ({
      lat: event.detail.lat,
      lng: event.detail.lng,
    }),
  });
  blazor.registerCustomEventType("mapcairn-error", {
    createEventArgs: (event) => ({
      name: event.detail.name,
      message: event.detail.message,
    }),
  });
}
