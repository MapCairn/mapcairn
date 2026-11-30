// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  type CatalogueStatusWords,
  catalogueStatusView,
  catalogueWords,
  isLoading,
} from "./catalogueStatusView";
import type { CatalogueView } from "./catalogueView";

const WORDS: CatalogueStatusWords = {
  loading: "Loading layers",
  failure: "Layers could not be loaded.",
  empty: "No layers are available.",
  skipped: "2 layers could not be shown",
  tryAgain: "Try again",
};

function catalogue(overrides: Partial<CatalogueView> = {}): CatalogueView {
  return {
    status: "ready",
    skipped: 0,
    refresh: "idle",
    failed: false,
    awaited: true,
    ...overrides,
  };
}

const quiet = { retrying: false, now: false };

describe("catalogueWords", () => {
  const messages = new FakeMessageCatalogue({
    overrides: {
      "describe.layersLoading": "L-loading",
      "describe.layersLoadFailed": "L-load-failed",
      "describe.layersRefreshFailed": "L-refresh-failed",
      "describe.noLayers": "L-none",
      "describe.layersSkipped": "L-skipped {count}|L-skipped-many {count}",
      "layers.tryAgain": "L-try-again",
    },
  });

  it("says each thing in the catalogue's words, one key for each", () => {
    expect(catalogueWords({ failedLoad: true, skipped: 3, messages })).toEqual({
      loading: "L-loading",
      failure: "L-load-failed",
      empty: "L-none",
      skipped: "L-skipped-many 3",
      tryAgain: "L-try-again",
    });
  });

  it("says a failed refresh as its own words, which keep the last list", () => {
    expect(
      catalogueWords({ failedLoad: false, skipped: 1, messages }).failure,
    ).toBe("L-refresh-failed");
  });

  it("says the singular for one skipped definition", () => {
    expect(
      catalogueWords({ failedLoad: false, skipped: 1, messages }).skipped,
    ).toBe("L-skipped 1");
  });

  it("is English with the standard catalogue", () => {
    const english = catalogueWords({
      failedLoad: true,
      skipped: 1,
      messages: new FakeMessageCatalogue(),
    });

    expect(english.loading).toBe("Loading layers");
    expect(english.failure).toBe("Layers could not be loaded.");
    expect(english.empty).toBe("No layers are available.");
    expect(english.skipped).toBe("1 layer could not be shown");
    expect(english.tryAgain).toBe("Try again");
  });
});

describe("isLoading", () => {
  it("is true while the catalogue loads or while a refresh of its list loads", () => {
    expect(isLoading(catalogue({ status: "loading" }))).toBe(true);
    expect(isLoading(catalogue({ refresh: "loading" }))).toBe(true);
  });

  it("is false otherwise", () => {
    expect(isLoading(catalogue())).toBe(false);
    expect(isLoading(catalogue({ status: "failed", failed: true }))).toBe(
      false,
    );
    expect(isLoading(catalogue({ refresh: "failed", failed: true }))).toBe(
      false,
    );
  });
});

describe("catalogueStatusView", () => {
  it("shows nothing for a ready catalogue with layers", () => {
    expect(catalogueStatusView(catalogue(), 3, quiet, WORDS)).toEqual({
      retry: null,
      loading: null,
      empty: null,
      skipped: null,
    });
  });

  it("says layers are loading, as plain text, while the catalogue loads", () => {
    expect(
      catalogueStatusView(catalogue({ status: "loading" }), 0, quiet, WORDS),
    ).toEqual({
      retry: null,
      loading: "Loading layers",
      empty: null,
      skipped: null,
    });
  });

  it("says nothing of a refresh that the host started and that is only loading", () => {
    expect(
      catalogueStatusView(catalogue({ refresh: "loading" }), 3, quiet, WORDS),
    ).toEqual({ retry: null, loading: null, empty: null, skipped: null });
  });

  it("shows the failure with Try again, not busy, after a failed load", () => {
    const view = catalogueStatusView(
      catalogue({ status: "failed", failed: true }),
      0,
      quiet,
      WORDS,
    );

    expect(view).toEqual({
      retry: {
        text: "Layers could not be loaded.",
        failed: true,
        busy: false,
        tryAgain: "Try again",
      },
      loading: null,
      empty: null,
      skipped: null,
    });
  });

  it("shows the failure with Try again after a failed refresh, with the last list still shown", () => {
    const view = catalogueStatusView(
      catalogue({ refresh: "failed", failed: true }),
      2,
      quiet,
      WORDS,
    );

    expect(view.retry).toMatchObject({ failed: true, busy: false });
    expect(view.empty).toBeNull();
  });

  it("keeps Try again, busy, with the loading words in place of the failure, while it retries", () => {
    const view = catalogueStatusView(
      catalogue({ status: "loading", failed: true }),
      0,
      { retrying: true, now: true },
      WORDS,
    );

    expect(view.retry).toEqual({
      text: "Loading layers",
      failed: false,
      busy: true,
      tryAgain: "Try again",
    });
    expect(view.loading).toBeNull();
  });

  it("keeps Try again, busy, while a retry of a failed refresh loads", () => {
    const view = catalogueStatusView(
      catalogue({ refresh: "loading", failed: false }),
      2,
      { retrying: true, now: true },
      WORDS,
    );

    expect(view.retry).toMatchObject({ busy: true, failed: false });
  });

  it("does not show Try again once a retry has recovered, even in the look that saw it stop", () => {
    const view = catalogueStatusView(
      catalogue(),
      2,
      { retrying: true, now: false },
      WORDS,
    );

    expect(view.retry).toBeNull();
  });

  it("is busy only while the catalogue loads, not for a retry that has not begun to", () => {
    const view = catalogueStatusView(
      catalogue({ status: "failed", failed: true }),
      0,
      { retrying: true, now: false },
      WORDS,
    );

    expect(view.retry).toMatchObject({ busy: false, failed: true });
  });

  it("says no layers are available for a ready, empty list", () => {
    expect(catalogueStatusView(catalogue(), 0, quiet, WORDS).empty).toBe(
      "No layers are available.",
    );
  });

  it("does not say it for a list that is not ready", () => {
    expect(
      catalogueStatusView(catalogue({ status: "loading" }), 0, quiet, WORDS)
        .empty,
    ).toBeNull();
    expect(
      catalogueStatusView(
        catalogue({ status: "failed", failed: true }),
        0,
        quiet,
        WORDS,
      ).empty,
    ).toBeNull();
  });

  it("says how many definitions could not be shown, above the layers", () => {
    expect(
      catalogueStatusView(catalogue({ skipped: 2 }), 3, quiet, WORDS).skipped,
    ).toBe("2 layers could not be shown");
  });

  it("does not say the loading words twice while a retry shows them", () => {
    const view = catalogueStatusView(
      catalogue({ status: "loading", failed: true }),
      0,
      { retrying: true, now: true },
      WORDS,
    );

    expect([view.retry?.text, view.loading]).toEqual(["Loading layers", null]);
  });
});
