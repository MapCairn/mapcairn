// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { GeometryError } from "../geometry/errors";
import {
  FeatureQueryError,
  type FeatureQueryErrorKind,
  FileOpenError,
  LayerError,
  type LayerErrorKind,
  LocationError,
  MapEngineError,
  type MapEngineErrorReason,
  MapImageExportError,
  type MapImageExportErrorKind,
  PortAbortError,
  type RequestFailureKind,
  RoutingError,
  type RoutingErrorKind,
  SearchError,
  type SearchErrorKind,
  ServiceError,
} from "./errors";

const REQUEST_KINDS: readonly RequestFailureKind[] = [
  "network",
  "unauthorized",
  "rate-limited",
  "server",
  "invalid",
];

describe("port errors", () => {
  it("carries the layer error kind and a default message", () => {
    const error = new LayerError("empty");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("LayerError");
    expect(error.kind).toBe("empty");
    expect(error.message).toContain("empty");
    expect(new LayerError("network", "Offline.").message).toBe("Offline.");
  });

  it("carries every layer error kind: the request kinds, empty and aborted", () => {
    const kinds: LayerErrorKind[] = [...REQUEST_KINDS, "empty", "aborted"];
    for (const kind of kinds) {
      expect(new LayerError(kind).kind).toBe(kind);
      expect(new LayerError(kind).message).toContain(kind);
    }
  });

  it("carries every search error kind, which are the request kinds", () => {
    const kinds: SearchErrorKind[] = [...REQUEST_KINDS];
    for (const kind of kinds) {
      const error = new SearchError(kind);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe("SearchError");
      expect(error.kind).toBe(kind);
      expect(error.message).toContain(kind);
    }
  });

  it("makes every port's request error a ServiceError that keeps the status it is given", () => {
    const errors = [
      new SearchError("unauthorized", undefined, { status: 401 }),
      new LayerError("server", undefined, { status: 503 }),
      new RoutingError("rate-limited", undefined, { status: 429 }),
      new FeatureQueryError("invalid", undefined, { status: 404 }),
    ];
    expect(errors.map((error) => error instanceof ServiceError)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(errors.map((error) => error.status)).toEqual([401, 503, 429, 404]);
    expect(new LayerError("network").status).toBeUndefined();
  });

  it("keeps the cause it is given, as an Error does", () => {
    const cause = new TypeError("Failed to fetch");
    expect(new LayerError("network", undefined, { cause }).cause).toBe(cause);
  });

  it("carries the location error kind and accepts a custom message", () => {
    const error = new LocationError("denied", "No permission.");
    expect(error.name).toBe("LocationError");
    expect(error.kind).toBe("denied");
    expect(error.message).toBe("No permission.");
  });

  it("carries the routing error kind and a default message", () => {
    const kinds: RoutingErrorKind[] = [
      ...REQUEST_KINDS,
      "no-route",
      "aborted",
      "unsupported",
    ];
    for (const kind of kinds) {
      const error = new RoutingError(kind);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe("RoutingError");
      expect(error.kind).toBe(kind);
      expect(error.message).toContain(kind);
    }
    expect(new RoutingError("network", "Offline.").message).toBe("Offline.");
  });

  it("carries the feature query error kind and a default message", () => {
    const kinds: FeatureQueryErrorKind[] = [
      ...REQUEST_KINDS,
      "unsupported",
      "aborted",
    ];
    for (const kind of kinds) {
      const error = new FeatureQueryError(kind);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe("FeatureQueryError");
      expect(error.kind).toBe(kind);
      expect(error.message).toContain(kind);
    }
    expect(new FeatureQueryError("network", "Offline.").message).toBe(
      "Offline.",
    );
  });

  it("carries the file open error kind and a default message", () => {
    const error = new FileOpenError("too-large");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("FileOpenError");
    expect(error.kind).toBe("too-large");
    expect(error.message).toContain("too-large");
    expect(new FileOpenError("unreadable", "Bad file.").message).toBe(
      "Bad file.",
    );
  });

  it("carries the map engine error kind", () => {
    const error = new MapEngineError("webgl-unavailable");
    expect(error.name).toBe("MapEngineError");
    expect(error.kind).toBe("webgl-unavailable");
    expect("reason" in error).toBe(false);
    expect(error.message).toContain("webgl-unavailable");
  });

  it("gives every MapEngineErrorReason a kind that equals it", () => {
    const known: Record<MapEngineErrorReason, true> = {
      "webgl-unavailable": true,
      "load-failed": true,
      "interface-load-failed": true,
      stopped: true,
      "export-failed": true,
    };
    const reasons = Object.keys(known) as MapEngineErrorReason[];
    for (const reason of reasons) {
      const error = new MapEngineError(reason);
      expect(error.kind).toBe(reason);
    }
  });

  it("carries the image export error kind, and stays a MapEngineError that failed to export", () => {
    const kinds: MapImageExportErrorKind[] = [
      "invalid",
      "too-large",
      "timed-out",
    ];
    for (const kind of kinds) {
      const error = new MapImageExportError(kind, "Too big.");
      expect(error).toBeInstanceOf(MapEngineError);
      expect(error.name).toBe("MapImageExportError");
      expect("reason" in error).toBe(false);
      expect(error.kind).toBe(kind);
      expect(error.message).toBe("Too big.");
    }
  });

  it("takes the same options bag on every port error class", () => {
    const cause = new Error("underneath");
    const made: readonly Error[] = [
      new ServiceError("network", "Offline.", { cause, status: 0 }),
      new SearchError("network", "Offline.", { cause }),
      new LocationError("denied", "No.", { cause }),
      new FileOpenError("unreadable", "Bad.", { cause }),
      new MapEngineError("load-failed", "Gone.", { cause }),
      new MapImageExportError("too-large", "Big.", { cause }),
      new GeometryError("invalid", "Bad shape.", { cause }),
      new PortAbortError({ cause }),
    ];
    for (const error of made) {
      expect(error.cause).toBe(cause);
    }
  });

  it("leaves cause unset when none is given", () => {
    const made: readonly Error[] = [
      new LocationError("denied"),
      new FileOpenError("unreadable"),
      new MapEngineError("load-failed"),
      new MapImageExportError("invalid", "Bad."),
      new GeometryError("empty"),
      new PortAbortError(),
      new ServiceError("network", "Offline.", {}),
    ];
    for (const error of made) {
      expect("cause" in error).toBe(false);
    }
  });

  it("carries the HTTP status on the request family only", () => {
    expect(new RoutingError("server", "Down.", { status: 503 }).status).toBe(
      503,
    );
    expect(new SearchError("network").status).toBeUndefined();
  });

  it("names the abort error so callers can ignore it", () => {
    const error = new PortAbortError();
    expect(error.name).toBe("PortAbortError");
    expect(error.kind).toBe("aborted");
    expect(error).toBeInstanceOf(Error);
  });
});
