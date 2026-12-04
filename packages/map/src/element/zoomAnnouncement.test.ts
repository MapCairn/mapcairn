// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceZoom } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createZoomAnnouncement,
  ZOOM_ANNOUNCE_DELAY_MS,
} from "./zoomAnnouncement";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(initial = 2) {
  const announce = vi.fn();
  let zoom = initial;
  const announcement = createZoomAnnouncement(announce, () => zoom);
  return {
    announce,
    announcement,
    setZoom: (next: number) => {
      zoom = next;
    },
  };
}

describe("createZoomAnnouncement", () => {
  it("announces the zoom once it has settled for the delay, and only then", () => {
    const { announce, announcement } = setup(3.46);

    announcement.request();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS - 1);
    expect(announce).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(announce).toHaveBeenCalledExactlyOnceWith(announceZoom(3.46));
  });

  it("reads the zoom when the timer ends, not when it was asked", () => {
    const { announce, announcement, setZoom } = setup(2);

    announcement.request();
    setZoom(7);
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS);

    expect(announce).toHaveBeenCalledExactlyOnceWith(announceZoom(7));
  });

  it("reads a gesture of many requests once, from the last of them", () => {
    const { announce, announcement } = setup();

    announcement.request();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS - 100);
    announcement.request();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS - 100);
    expect(announce).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(announce).toHaveBeenCalledOnce();
  });

  it("pushes a waiting request back when the zoom moves, and stays silent for a change nobody asked for", () => {
    const { announce, announcement } = setup();

    announcement.zoomChanged();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS * 2);
    expect(announce).not.toHaveBeenCalled();

    announcement.request();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS - 100);
    announcement.zoomChanged();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS - 100);
    expect(announce).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(announce).toHaveBeenCalledOnce();
  });

  it("ends the request when it is announced, so a later change stays silent", () => {
    const { announce, announcement } = setup();

    announcement.request();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS);
    announcement.zoomChanged();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
  });

  it("drops a waiting request when disposed", () => {
    const { announce, announcement } = setup();

    announcement.request();
    announcement.dispose();
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS * 2);

    expect(announce).not.toHaveBeenCalled();
  });
});
