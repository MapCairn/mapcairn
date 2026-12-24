// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { CLIENT_ERROR_REPORT_PATH } from "../../constants/clientErrorReporting";
import {
  BeaconErrorReporter,
  type ErrorReportingWindow,
  MAX_REPORTS_PER_PAGE,
} from "./BeaconErrorReporter";

async function readBeaconBody(blob: unknown): Promise<Record<string, unknown>> {
  const text = await (blob as Blob).text();
  return JSON.parse(text);
}

describe("BeaconErrorReporter", () => {
  let sendBeacon: Mock<(url: string, data: Blob) => boolean>;
  let uninstall: (() => void) | undefined;

  beforeEach(() => {
    sendBeacon = vi
      .fn<(url: string, data: Blob) => boolean>()
      .mockReturnValue(true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
  });

  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("report", () => {
    it("sends an Error's message, stack, current URL and source by beacon", async () => {
      new BeaconErrorReporter().report(new Error("boom"), "error");

      expect(sendBeacon).toHaveBeenCalledTimes(1);
      const [path, blob] = sendBeacon.mock.calls[0] as [string, Blob];
      expect(path).toBe(CLIENT_ERROR_REPORT_PATH);
      const body = await readBeaconBody(blob);
      expect(body.message).toBe("boom");
      expect(body.stack).toContain("boom");
      expect(body.url).toBe(
        `${window.location.origin}${window.location.pathname}`,
      );
      expect(body.source).toBe("error");
    });

    it("sends only the origin and path, never the query or the hash that can hold the user's position", async () => {
      // A real Location also carries the query and hash; the reporter must ignore them.
      const location = {
        href: "https://mapcairn.example/map?q=home#map=18/-33.92530/18.42410",
        search: "?q=home",
        hash: "#map=18/-33.92530/18.42410",
        origin: "https://mapcairn.example",
        pathname: "/map",
      };
      const target: ErrorReportingWindow = {
        location,
        navigator: {
          sendBeacon,
        },
        fetch: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      const reporter = new BeaconErrorReporter({ getWindow: () => target });

      reporter.report(new Error("boom"), "error");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.url).toBe("https://mapcairn.example/map");
      expect(JSON.stringify(body)).not.toContain("-33.92530");
    });

    it("cuts the position out of an address in the message or the stack", async () => {
      const page = `${window.location.origin}/map`;
      const error = new Error(
        `A history state object with URL '${page}?q=home#map=18/-33.92530/18.42410' cannot be created`,
      );
      error.stack = [
        "Error: https://tiles.example/18/144487/157301.pbf?key=abc failed",
        `    at load (${page}/assets/app.js?v=1:10:5)`,
        `    at start (${page}/assets/app.js:20:7)`,
      ].join("\n");

      new BeaconErrorReporter().report(error, "error");

      const [, blob] = sendBeacon.mock.calls[0] as [string, Blob];
      const body = await readBeaconBody(blob);
      expect(body.message).toBe(
        `A history state object with URL '${page}' cannot be created`,
      );
      expect(body.stack).toBe(
        [
          "Error: https://tiles.example failed",
          `    at load (${page}/assets/app.js)`,
          `    at start (${page}/assets/app.js:20:7)`,
        ].join("\n"),
      );
    });

    it.each([
      ["a bracket before the hash", "/map?q=a(b)#map=18/-33.92530/18.42410"],
      [
        "a quotation mark before the hash",
        "/map?q=a'b#map=18/-33.92530/18.42410",
      ],
      [
        "another address right after it",
        '","https://tiles.example/18/-33.92530',
      ],
    ])("cuts the position out of an address with %s", async (_, rest) => {
      new BeaconErrorReporter().report(
        new Error(`at ${window.location.origin}${rest} failed`),
        "error",
      );

      const [, blob] = sendBeacon.mock.calls[0] as [string, Blob];
      const { message } = await readBeaconBody(blob);
      expect(message).not.toContain("33.92530");
      expect(message).toMatch(/ failed$/);
    });

    it("cuts an origin that only starts like this one to its origin", async () => {
      const other = `${window.location.origin}.other.example`;
      new BeaconErrorReporter().report(
        new Error(`${other}/18/144487/157301.pbf failed`),
        "error",
      );

      const [, blob] = sendBeacon.mock.calls[0] as [string, Blob];
      const { message } = await readBeaconBody(blob);
      expect(message).toBe(`${other} failed`);
    });

    it("sends the same error at most once per page load", () => {
      const reporter = new BeaconErrorReporter();
      const error = new Error("repeat");

      const sameAgain = new Error("repeat");
      sameAgain.stack = error.stack;

      reporter.report(error, "error");
      reporter.report(error, "error");
      reporter.report(sameAgain, "unhandledrejection");

      expect(sendBeacon).toHaveBeenCalledTimes(1);
    });

    it("treats the same message with a different stack as a different error", () => {
      const reporter = new BeaconErrorReporter();
      const first = new Error("same");
      const second = new Error("same");
      second.stack = "Error: same\n    at elsewhere";

      reporter.report(first, "error");
      reporter.report(second, "error");

      expect(sendBeacon).toHaveBeenCalledTimes(2);
    });

    it(`stops sending after ${MAX_REPORTS_PER_PAGE} distinct reports per page load`, () => {
      const reporter = new BeaconErrorReporter();

      for (let index = 0; index < MAX_REPORTS_PER_PAGE + 3; index += 1) {
        reporter.report(new Error(`error ${index}`), "error");
      }

      expect(sendBeacon).toHaveBeenCalledTimes(MAX_REPORTS_PER_PAGE);
    });

    it("stringifies a reason that is not an Error, with no stack", async () => {
      new BeaconErrorReporter().report(
        "something went wrong",
        "unhandledrejection",
      );

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("something went wrong");
      expect(body.stack).toBeUndefined();
      expect(body.source).toBe("unhandledrejection");
    });

    it("names an Error with an empty message by its name, so the route accepts the report", async () => {
      new BeaconErrorReporter().report(new TypeError(""), "error");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("TypeError");
    });

    it("sends the word Error for an Error with neither message nor name", async () => {
      const nameless = new Error("");
      nameless.name = "";

      new BeaconErrorReporter().report(nameless, "error");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("Error");
    });

    it("sends the word Error for an empty reason that is not an Error", async () => {
      new BeaconErrorReporter().report("", "unhandledrejection");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("Error");
    });

    it("cuts an oversized message to the length the route accepts", async () => {
      new BeaconErrorReporter().report(new Error("x".repeat(5000)), "error");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect((body.message as string).length).toBe(2000);
    });

    it("falls back to fetch with keepalive when sendBeacon is missing or refuses", () => {
      vi.stubGlobal("navigator", { ...navigator, sendBeacon: undefined });
      const fetchMock = vi.fn().mockResolvedValue(new Response(null));
      vi.stubGlobal("fetch", fetchMock);

      new BeaconErrorReporter().report(new Error("boom"), "error");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(path).toBe(CLIENT_ERROR_REPORT_PATH);
      expect(init).toMatchObject({ method: "POST", keepalive: true });
    });

    it("swallows a failed fetch", async () => {
      vi.stubGlobal("navigator", { ...navigator, sendBeacon: () => false });
      const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
      vi.stubGlobal("fetch", fetchMock);

      new BeaconErrorReporter().report(new Error("boom"), "error");
      await Promise.resolve();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("never throws, even when sendBeacon throws", () => {
      sendBeacon.mockImplementation(() => {
        throw new Error("nope");
      });

      expect(() =>
        new BeaconErrorReporter().report(new Error("boom"), "error"),
      ).not.toThrow();
    });

    it("does nothing without a window", () => {
      const reporter = new BeaconErrorReporter({ getWindow: () => undefined });

      reporter.report(new Error("boom"), "error");

      expect(sendBeacon).not.toHaveBeenCalled();
      expect(() => reporter.install()()).not.toThrow();
    });
  });

  describe("install", () => {
    it("reports an uncaught script error", async () => {
      uninstall = new BeaconErrorReporter().install();
      const event = new Event("error") as ErrorEvent;
      Object.defineProperty(event, "error", {
        value: new Error("script boom"),
      });
      window.dispatchEvent(event);

      expect(sendBeacon).toHaveBeenCalledTimes(1);
      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("script boom");
      expect(body.source).toBe("error");
    });

    it("falls back to the event message when there is no error object", async () => {
      uninstall = new BeaconErrorReporter().install();
      const event = new Event("error") as ErrorEvent;
      Object.defineProperty(event, "message", { value: "Resize loop" });
      window.dispatchEvent(event);

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("Resize loop");
    });

    it("drops a bare cross-origin Script error, which has no file, line or stack to act on", () => {
      uninstall = new BeaconErrorReporter().install();
      const event = new Event("error") as ErrorEvent;
      Object.defineProperty(event, "message", { value: "Script error." });
      window.dispatchEvent(event);

      expect(sendBeacon).not.toHaveBeenCalled();
    });

    it("still reports a Script error that carries a stack", async () => {
      new BeaconErrorReporter().report(new Error("Script error."), "error");

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("Script error.");
    });

    it("reports an unhandled promise rejection", async () => {
      uninstall = new BeaconErrorReporter().install();
      const event = new Event("unhandledrejection") as PromiseRejectionEvent;
      Object.defineProperty(event, "reason", { value: new Error("rejected") });
      window.dispatchEvent(event);

      const body = await readBeaconBody(sendBeacon.mock.calls[0]?.[1]);
      expect(body.message).toBe("rejected");
      expect(body.source).toBe("unhandledrejection");
    });

    it("stops reporting once uninstalled", () => {
      new BeaconErrorReporter().install()();
      window.dispatchEvent(new Event("error"));

      expect(sendBeacon).not.toHaveBeenCalled();
    });
  });
});
