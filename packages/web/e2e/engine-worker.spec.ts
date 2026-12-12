// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { hostMessage } from "../src/i18n/hostMessages";
import { expect, test } from "./fixtures";
import {
  MAPLIBRE_WORKER_PATTERN,
  MINIMAL_VECTOR_STYLE,
  SPRITE_PATTERN,
  TRANSPARENT_PNG,
  VECTOR_STYLE_PATTERN,
} from "./support/network";

/*
 * A pin on the real engine's wording of a worker that fails to load. The
 * adapter tells a worker failure from other source-less errors by the engine's
 * own message alone (`WORKER_FAILED_MESSAGE` in the adapter package's
 * `engineErrors.ts`), and a `maplibre-gl` upgrade that rewords it would pass
 * the unit tests against the fake engine. This spec runs the real engine and
 * makes its worker script fail, so the message has to match for the map to
 * fail the way it does (see the comment in the test). The style is served with
 * a sprite, whose fetch starts with the style load on the main thread, so the
 * test can hold the worker back until the style document is in.
 */

/** The sprite the style names, whose JSON and image this spec serves itself. */
const SPRITE_URL = "https://tiles.openfreemap.org/sprites/osm";

/** An empty sprite index: no images, so the engine draws nothing from it. */
const EMPTY_SPRITE_JSON = "{}";

/** What the sprite request gets: its JSON index, or its image. */
function spriteAnswer(request: { url(): string }): {
  contentType: string;
  body: string | Buffer;
} {
  if (request.url().endsWith(".json")) {
    return { contentType: "application/json", body: EMPTY_SPRITE_JSON };
  }
  return { contentType: "image/png", body: TRANSPARENT_PNG };
}

test.describe("the engine's worker", () => {
  test.use({ reducedMotion: "reduce" });

  test("a worker that fails to load after the style is in stops the map starting", async ({
    page,
    mapPage,
    messages,
  }) => {
    // Hold every worker script request back, so the engine has no workers and
    // no tile of the style's sources ever loads.
    let failWorker: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      failWorker = resolve;
    });
    await page.route(MAPLIBRE_WORKER_PATTERN, async (route) => {
      await held;
      await route.abort();
    });
    // A sprite gives the test a moment that is certainly after `style.load`:
    // MapLibre starts the sprite fetches inside the style's own load, before it
    // fires `style.load`, so a sprite response arriving means it has fired.
    await page.route(SPRITE_PATTERN, (route) =>
      route.fulfill({
        status: 200,
        headers: { "access-control-allow-origin": "*" },
        ...spriteAnswer(route.request()),
      }),
    );
    await page.route(VECTOR_STYLE_PATTERN, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          ...MINIMAL_VECTOR_STYLE,
          sprite: SPRITE_URL,
        }),
      }),
    );
    // Listen before navigating: the map starts on page load, and a response
    // that arrives before the listener exists would never be seen.
    const spriteIn = page.waitForResponse(SPRITE_PATTERN);
    await page.goto("/map", { waitUntil: "domcontentloaded" });
    // The style document and its sprite are in, so the adapter knows the style
    // loaded, and the map is still busy: with no worker, the style's sources
    // never load and the engine never fires `load`.
    await spriteIn;

    // Now fail the worker. The engine fires a source-less `error` event whose
    // message `engineErrors.ts` matches, so the mount fails with the page's
    // notice for a map that cannot start. An engine that rewords the message
    // makes the adapter report an ordinary tile error instead, the mount never
    // settles, and the notice never appears: this test then fails.
    failWorker();

    const notice = page.getByTestId("engine-error");
    await expect(notice).toContainText(messages["app.banner.engineFailed"]);
    await expect(
      notice.getByRole("button", { name: hostMessage("app.reload") }),
    ).toBeVisible();
    await expect(mapPage.host).toHaveAttribute("data-state", "error");
  });
});
