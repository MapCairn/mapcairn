// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { RoutingError, type RoutingErrorKind } from "../ports/errors";
import type { LatLng } from "../ports/geometry";
import type {
  ReachableAreaRequest,
  ReachableAreaResult,
  RouteResult,
  RoutingProvider,
  TravelMode,
} from "../ports/routing";
import { expectServiceError } from "./serviceErrorExpectation";

/** The failures a provider can be scripted to report. The others need no script. */
export type ScriptedRoutingFailure = Exclude<
  RoutingErrorKind,
  "aborted" | "invalid"
>;

/**
 * How the routing contract scripts a provider. A real adapter implements
 * these by mocking its network layer, typically `fetch`.
 */
export interface RoutingProviderControls {
  /** Makes every later `route` answer with this route. */
  willReturnRoute(result: RouteResult): void;
  /** Makes every later `reachableArea` answer with these areas. */
  willReturnArea(result: ReachableAreaResult): void;
  /** Makes every later request fail the way `kind` describes. */
  willFail(kind: ScriptedRoutingFailure): void;
  /** Keeps the next request pending until its signal aborts. */
  hold(): void;
  /**
   * Makes every later request read an answer larger than whatever limit the
   * provider applies to the size of an answer. A provider is free to choose
   * its limit (the subject can lower it so the answer stays small), and the
   * suite requires only that the answer is refused.
   */
  respondWithOversizeAnswer(): void;
}

/** One routing provider under test, with its controls. */
export interface RoutingProviderSubject {
  /** The routing provider under test. */
  readonly provider: RoutingProvider;
  /** How the contract scripts it. */
  readonly controls: RoutingProviderControls;
}

const PARIS: LatLng = { lat: 48.8566, lng: 2.3522 };
const LYON: LatLng = { lat: 45.764, lng: 4.8357 };
const MARSEILLE: LatLng = { lat: 43.2965, lng: 5.3698 };

const ROUTE: RouteResult = {
  features: [
    {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [2.3522, 48.8566],
          [4.8357, 45.764],
        ],
      },
      properties: { distanceMeters: 465000, durationSeconds: 16200 },
    },
    {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [4.8357, 45.764],
          [4.85, 44.9],
          [5.3698, 43.2965],
        ],
      },
      properties: { distanceMeters: 315000, durationSeconds: 12600 },
    },
  ],
  distanceMeters: 780000,
  durationSeconds: 28800,
};

const AREA: ReachableAreaResult = {
  features: [
    {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [2.33, 48.85],
            [2.37, 48.85],
            [2.37, 48.87],
            [2.33, 48.87],
            [2.33, 48.85],
          ],
        ],
      },
      properties: { minutes: 10 },
    },
  ],
};

/**
 * The provider's `reachableArea`, or `undefined` when it has none: the area
 * tests run only for a provider that offers the member.
 */
function areaOf(
  provider: RoutingProvider,
):
  | ((request: ReachableAreaRequest) => Promise<ReachableAreaResult>)
  | undefined {
  return provider.reachableArea?.bind(provider);
}

/** The provider's `reachableArea`, for a test that runs only when it has one. */
function requireArea(
  provider: RoutingProvider,
): (request: ReachableAreaRequest) => Promise<ReachableAreaResult> {
  const found = areaOf(provider);
  if (found === undefined) {
    throw new Error("The provider has no reachableArea.");
  }
  return found;
}

const MODES: readonly TravelMode[] = ["drive", "walk", "cycle"];

// Written out, not read from REQUEST_FAILURE_KINDS: a suite must not start
// requiring a kind added in a minor release.
const SCRIPTED_FAILURES: readonly ScriptedRoutingFailure[] = [
  "network",
  "no-route",
  "rate-limited",
  "unsupported",
  "unauthorized",
  "server",
];

const NOT_ON_THE_GLOBE: readonly LatLng[] = [
  { lat: Number.NaN, lng: 2 },
  { lat: 48, lng: Number.POSITIVE_INFINITY },
  { lat: 91, lng: 2 },
  { lat: -91, lng: 2 },
  { lat: 48, lng: 181 },
  { lat: 48, lng: -181 },
];

/** The kind of error a promise rejects with, failing the test if it resolves. */
async function failureKind(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(RoutingError);
  const { kind } = error as RoutingError;
  expectServiceError(error, RoutingError, kind);
  return kind;
}

/**
 * Runs the shared behavioral suite for a `RoutingProvider`. Every test
 * calls `create` for a fresh subject.
 */
export function runRoutingProviderContract(
  name: string,
  create: () => RoutingProviderSubject,
): void {
  describe(`RoutingProvider contract: ${name}`, () => {
    describe("route", () => {
      it("resolves a line feature for each leg, with a distance and a duration", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        const result = await provider.route({
          stops: [PARIS, LYON, MARSEILLE],
          mode: "walk",
        });
        expect(result.features.length).toBeGreaterThan(0);
        for (const leg of result.features) {
          expect(leg.type).toBe("Feature");
          expect(leg.geometry.type).toBe("LineString");
          expect(leg.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
          for (const position of leg.geometry.coordinates) {
            expect(position).toHaveLength(2);
            expect(Number.isFinite(position[0])).toBe(true);
            expect(Number.isFinite(position[1])).toBe(true);
          }
          expect(Number.isFinite(leg.properties.distanceMeters)).toBe(true);
          expect(leg.properties.distanceMeters).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(leg.properties.durationSeconds)).toBe(true);
          expect(leg.properties.durationSeconds).toBeGreaterThanOrEqual(0);
        }
      });

      it("totals the distance in meters and the duration in seconds of its legs", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        const result = await provider.route({
          stops: [PARIS, LYON, MARSEILLE],
          mode: "drive",
        });
        const distance = result.features.reduce(
          (sum, leg) => sum + leg.properties.distanceMeters,
          0,
        );
        const duration = result.features.reduce(
          (sum, leg) => sum + leg.properties.durationSeconds,
          0,
        );
        expect(result.distanceMeters).toBeCloseTo(distance, 3);
        expect(result.durationSeconds).toBeCloseTo(duration, 3);
      });

      for (const mode of MODES) {
        it(`answers the ${mode} mode, or rejects it as unsupported`, async () => {
          const { provider, controls } = create();
          controls.willReturnRoute(ROUTE);
          const outcome = await provider
            .route({ stops: [PARIS, MARSEILLE], mode })
            .then(
              () => "resolved",
              (reason: unknown) => reason,
            );
          if (outcome !== "resolved") {
            expect(outcome).toBeInstanceOf(RoutingError);
            expect((outcome as RoutingError).kind).toBe("unsupported");
          }
        });
      }

      it("rejects a mode it does not know as unsupported", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        const kind = await failureKind(
          provider.route({
            stops: [PARIS, MARSEILLE],
            mode: "teleport" as TravelMode,
          }),
        );
        expect(kind).toBe("unsupported");
      });

      it("rejects fewer than two stops as invalid", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        expect(
          await failureKind(provider.route({ stops: [], mode: "walk" })),
        ).toBe("invalid");
        expect(
          await failureKind(provider.route({ stops: [PARIS], mode: "walk" })),
        ).toBe("invalid");
      });

      it("rejects a stop that is not on the globe as invalid", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        for (const bad of NOT_ON_THE_GLOBE) {
          expect(
            await failureKind(
              provider.route({ stops: [PARIS, bad], mode: "walk" }),
            ),
          ).toBe("invalid");
        }
      });

      for (const kind of SCRIPTED_FAILURES) {
        it(`rejects a ${kind} failure with a RoutingError of that kind`, async () => {
          const { provider, controls } = create();
          controls.willFail(kind);
          expect(
            await failureKind(
              provider.route({ stops: [PARIS, MARSEILLE], mode: "walk" }),
            ),
          ).toBe(kind);
        });
      }

      it("refuses an answer larger than the provider's limit as invalid", async () => {
        const { provider, controls } = create();
        controls.respondWithOversizeAnswer();
        expect(
          await failureKind(
            provider.route({ stops: [PARIS, MARSEILLE], mode: "walk" }),
          ),
        ).toBe("invalid");
      });

      it("rejects as aborted when the signal has already fired", async () => {
        const { provider, controls } = create();
        controls.willReturnRoute(ROUTE);
        expect(
          await failureKind(
            provider.route({
              stops: [PARIS, MARSEILLE],
              mode: "walk",
              signal: AbortSignal.abort(),
            }),
          ),
        ).toBe("aborted");
      });

      it("rejects as aborted when the signal fires mid-request", async () => {
        const { provider, controls } = create();
        controls.hold();
        const controller = new AbortController();
        const pending = provider.route({
          stops: [PARIS, MARSEILLE],
          mode: "walk",
          signal: controller.signal,
        });
        controller.abort();
        expect(await failureKind(pending)).toBe("aborted");
      });
    });

    describe("reachableArea", () => {
      // A provider without the member has no area tests to run.
      const itArea = areaOf(create().provider) === undefined ? it.skip : it;

      itArea(
        "resolves polygon features, each with the minutes it covers",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.willReturnArea(AREA);
          const result = await reachableArea({
            origin: PARIS,
            minutes: 10,
            mode: "walk",
          });
          expect(result.features.length).toBeGreaterThan(0);
          for (const area of result.features) {
            expect(area.type).toBe("Feature");
            expect(["Polygon", "MultiPolygon"]).toContain(area.geometry.type);
            expect(area.geometry.coordinates.length).toBeGreaterThan(0);
            expect(Number.isFinite(area.properties.minutes)).toBe(true);
            expect(area.properties.minutes).toBeGreaterThan(0);
          }
        },
      );

      for (const mode of MODES) {
        itArea(
          `answers the ${mode} mode, or rejects it as unsupported`,
          async () => {
            const { provider, controls } = create();
            const reachableArea = areaOf(provider);
            if (reachableArea === undefined) {
              return;
            }
            controls.willReturnArea(AREA);
            const outcome = await reachableArea({
              origin: PARIS,
              minutes: 10,
              mode,
            }).then(
              () => "resolved",
              (reason: unknown) => reason,
            );
            if (outcome !== "resolved") {
              expect(outcome).toBeInstanceOf(RoutingError);
              expect((outcome as RoutingError).kind).toBe("unsupported");
            }
          },
        );
      }

      itArea("rejects a mode it does not know as unsupported", async () => {
        const { provider, controls } = create();
        const reachableArea = requireArea(provider);
        controls.willReturnArea(AREA);
        expect(
          await failureKind(
            reachableArea({
              origin: PARIS,
              minutes: 10,
              mode: "teleport" as TravelMode,
            }),
          ),
        ).toBe("unsupported");
      });

      itArea(
        "rejects minutes that are not greater than zero as invalid",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.willReturnArea(AREA);
          for (const minutes of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(
              await failureKind(
                reachableArea({ origin: PARIS, minutes, mode: "walk" }),
              ),
            ).toBe("invalid");
          }
        },
      );

      itArea(
        "rejects an origin that is not on the globe as invalid",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.willReturnArea(AREA);
          for (const origin of NOT_ON_THE_GLOBE) {
            expect(
              await failureKind(
                reachableArea({ origin, minutes: 10, mode: "walk" }),
              ),
            ).toBe("invalid");
          }
        },
      );

      for (const kind of SCRIPTED_FAILURES) {
        itArea(
          `rejects a ${kind} failure with a RoutingError of that kind`,
          async () => {
            const { provider, controls } = create();
            const reachableArea = areaOf(provider);
            if (reachableArea === undefined) {
              return;
            }
            controls.willFail(kind);
            expect(
              await failureKind(
                reachableArea({
                  origin: PARIS,
                  minutes: 10,
                  mode: "walk",
                }),
              ),
            ).toBe(kind);
          },
        );
      }

      itArea(
        "refuses an answer larger than the provider's limit as invalid",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.respondWithOversizeAnswer();
          expect(
            await failureKind(
              reachableArea({
                origin: PARIS,
                minutes: 10,
                mode: "walk",
              }),
            ),
          ).toBe("invalid");
        },
      );

      itArea(
        "rejects as aborted when the signal has already fired",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.willReturnArea(AREA);
          expect(
            await failureKind(
              reachableArea({
                origin: PARIS,
                minutes: 10,
                mode: "walk",
                signal: AbortSignal.abort(),
              }),
            ),
          ).toBe("aborted");
        },
      );

      itArea(
        "rejects as aborted when the signal fires mid-request",
        async () => {
          const { provider, controls } = create();
          const reachableArea = requireArea(provider);
          controls.hold();
          const controller = new AbortController();
          const pending = reachableArea({
            origin: PARIS,
            minutes: 10,
            mode: "walk",
            signal: controller.signal,
          });
          controller.abort();
          expect(await failureKind(pending)).toBe("aborted");
        },
      );
    });
  });
}
