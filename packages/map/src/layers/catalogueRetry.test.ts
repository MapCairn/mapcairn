// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { CatalogueRetry } from "./catalogueRetry";

describe("CatalogueRetry", () => {
  it("is not retrying before Try again is pressed, whatever the catalogue does", () => {
    const retry = new CatalogueRetry();

    expect(retry.observe(false)).toEqual({ retrying: false, now: false });
    expect(retry.observe(true)).toEqual({ retrying: false, now: false });
    expect(retry.observe(false)).toEqual({ retrying: false, now: false });
  });

  it("is retrying from the press, but not yet loading, until the catalogue says so", () => {
    const retry = new CatalogueRetry();
    retry.start();

    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
  });

  it("is retrying now while the catalogue loads", () => {
    const retry = new CatalogueRetry();
    retry.start();

    expect(retry.observe(true)).toEqual({ retrying: true, now: true });
    expect(retry.observe(true)).toEqual({ retrying: true, now: true });
  });

  it("ends after it has been seen loading and has stopped, saying it was retrying for that last look", () => {
    const retry = new CatalogueRetry();
    retry.start();
    retry.observe(true);

    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
    expect(retry.observe(false)).toEqual({ retrying: false, now: false });
  });

  it("takes a catalogue that publishes loading only after the press as one retry", () => {
    const retry = new CatalogueRetry();
    retry.start();
    retry.observe(false);
    retry.observe(false);
    retry.observe(true);

    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
    expect(retry.observe(false)).toEqual({ retrying: false, now: false });
  });

  it("starts a second retry from nothing, even after one that was cut short", () => {
    const retry = new CatalogueRetry();
    retry.start();
    retry.observe(true);
    retry.start();

    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
    expect(retry.observe(true)).toEqual({ retrying: true, now: true });
  });

  it("does not end on a look at the loading that came before the press", () => {
    const retry = new CatalogueRetry();
    retry.observe(true);
    retry.start();

    expect(retry.observe(false)).toEqual({ retrying: true, now: false });
  });
});
