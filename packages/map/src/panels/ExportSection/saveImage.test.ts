// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapImageDrawing } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { filenameFor, imageOptions, saveBlob } from "./saveImage";

const DRAWING: MapImageDrawing = {
  colour: "#1a73c8",
  halo: "#ffffff",
  marks: [{ kind: "dot", position: { lat: 1, lng: 2 } }],
};

describe("imageOptions", () => {
  it("asks for nothing when there are no credits and no shapes", () => {
    expect(imageOptions(undefined, undefined)).toBeUndefined();
  });

  it("asks for no credits line when the credits are an empty text", () => {
    expect(imageOptions("", undefined)).toBeUndefined();
  });

  it("asks for the credits alone", () => {
    expect(imageOptions("© Example", undefined)).toEqual({
      attribution: "© Example",
    });
  });

  it("asks for the shapes alone", () => {
    expect(imageOptions(undefined, DRAWING)).toEqual({ drawing: DRAWING });
  });

  it("asks for both", () => {
    expect(imageOptions("© Example", DRAWING)).toEqual({
      attribution: "© Example",
      drawing: DRAWING,
    });
  });
});

describe("filenameFor", () => {
  it("writes the year, month and day, padded to two digits", () => {
    expect(filenameFor(new Date(2026, 0, 5, 23, 59))).toBe(
      "map-2026-01-05.png",
    );
  });

  it("keeps a two-digit month and day as they are", () => {
    expect(filenameFor(new Date(2026, 10, 30, 0, 1))).toBe(
      "map-2026-11-30.png",
    );
  });

  it("names the day in the person's own time zone, not UTC", () => {
    const lateEvening = new Date(2026, 11, 31, 23, 30);

    expect(filenameFor(lateEvening)).toBe("map-2026-12-31.png");
  });
});

describe("saveBlob", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("clicks a download link for the blob, then frees the address once the task ends", () => {
    vi.useFakeTimers();
    const create = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:saved-image");
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const seen: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      seen.push({ href: this.href, download: this.download });
    });
    const blob = new Blob(["x"], { type: "image/png" });

    saveBlob(blob, "map-2026-11-09.png");

    expect(create).toHaveBeenCalledWith(blob);
    expect(seen).toEqual([
      { href: "blob:saved-image", download: "map-2026-11-09.png" },
    ]);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:saved-image");
  });
});
