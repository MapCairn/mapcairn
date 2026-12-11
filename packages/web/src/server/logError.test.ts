// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_ERROR_REPORT_MAX_BODY_BYTES,
  CLIENT_ERROR_REPORT_MAX_FIELD_LENGTH,
} from "../constants/clientErrorReporting";
import { answerClientErrorReport } from "./logError";

/**
 * Builds a minimal request-like object for `answerClientErrorReport()`, rather than a real
 * `Request`: happy-dom's `Request`/`Headers` polyfill (this project's
 * default test environment) silently strips "forbidden" request headers
 * (`Origin` and `Content-Length` among them) the same way a real browser's
 * own `fetch()` would for an *outgoing* request. That's the wrong
 * restriction here: this route reads headers off an *incoming* request as
 * a server receives them over the wire, where no such stripping happens.
 */
function makeRequest(
  body: unknown,
  method = "POST",
  rawBody?: string,
  headers?: Record<string, string>,
  { omitContentLength = false }: { omitContentLength?: boolean } = {},
): Request {
  const bodyText =
    rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  const defaultHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(omitContentLength || bodyText === undefined
      ? {}
      : {
          "Content-Length": String(new TextEncoder().encode(bodyText).length),
        }),
  };
  const headerMap = new Map(
    Object.entries({ ...defaultHeaders, ...headers }).map(([name, value]) => [
      name.toLowerCase(),
      value,
    ]),
  );
  const request = {
    method,
    headers: {
      get: (name: string) => headerMap.get(name.toLowerCase()) ?? null,
    },
    json: async () => JSON.parse(rawBody ?? JSON.stringify(body)),
  } as unknown as Request;
  return request;
}

const VALID_REPORT = {
  message: "boom",
  url: "https://mapcairn.org/",
  source: "error",
} as const;

describe("the client error report endpoint", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a valid client error report and responds 204", async () => {
    const response = await answerClientErrorReport(
      makeRequest({
        message: "boom",
        stack: "Error: boom\n at foo",
        url: "https://mapcairn.org/",
        source: "error",
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it("accepts a report with no stack", async () => {
    const response = await answerClientErrorReport(
      makeRequest({
        message: "boom",
        url: "https://mapcairn.org/",
        source: "unhandledrejection",
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a malformed payload", { message: 123 }, undefined],
    ["a body that isn't valid JSON", undefined, "not json"],
    [
      "a field longer than the maximum length",
      {
        message: "x".repeat(CLIENT_ERROR_REPORT_MAX_FIELD_LENGTH + 1),
        url: "https://mapcairn.org/",
        source: "error",
      },
      undefined,
    ],
  ] as const)("rejects %s without logging", async (_case, body, rawBody) => {
    const response = await answerClientErrorReport(
      makeRequest(body, "POST", rawBody),
    );

    expect(response.status).toBe(400);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("accepts a same-origin request with a matching Origin header", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        Origin: "https://mapcairn.org",
      }),
    );

    expect(response.status).toBe(204);
  });

  it.each([
    "https://mapcairn.com",
    "https://www.mapcairn.com",
    "https://www.mapcairn.org",
    "https://mapcairn.timothybrits.co.za",
  ])(
    "accepts a matching Origin from the previous address %s, so a page still open there can report an error",
    async (origin) => {
      const response = await answerClientErrorReport(
        makeRequest(VALID_REPORT, "POST", undefined, { Origin: origin }),
      );

      expect(response.status).toBe(204);
    },
  );

  it("rejects an Origin from the retired karta address", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        Origin: "https://karta.timothybrits.co.za",
      }),
    );

    expect(response.status).toBe(403);
  });

  it("accepts a request with no Origin header at all", async () => {
    const response = await answerClientErrorReport(makeRequest(VALID_REPORT));

    expect(response.status).toBe(204);
  });

  it("rejects a request from a mismatched Origin without logging", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        Origin: "https://evil.example.com",
      }),
    );

    expect(response.status).toBe(403);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("rejects a request whose Content-Length exceeds the maximum body size, without parsing it", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        "Content-Length": String(CLIENT_ERROR_REPORT_MAX_BODY_BYTES + 1),
      }),
    );

    expect(response.status).toBe(413);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("accepts a request whose Content-Length is within the maximum body size", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        "Content-Length": String(CLIENT_ERROR_REPORT_MAX_BODY_BYTES),
      }),
    );

    expect(response.status).toBe(204);
  });

  it("rejects a request with no Content-Length header at all, without parsing it", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, undefined, {
        omitContentLength: true,
      }),
    );

    expect(response.status).toBe(411);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("rejects a request with a non-numeric Content-Length header, without parsing it", async () => {
    const response = await answerClientErrorReport(
      makeRequest(VALID_REPORT, "POST", undefined, {
        "Content-Length": "not-a-number",
      }),
    );

    expect(response.status).toBe(411);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("logs only the origin and path of the page, dropping any query or hash a client sends", async () => {
    const response = await answerClientErrorReport(
      makeRequest({
        ...VALID_REPORT,
        url: "https://mapcairn.org/map?at=1#map=18/-33.92530/18.42410",
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[client-error]",
      expect.objectContaining({
        url: "https://mapcairn.org/map",
      }),
    );
    expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain(
      "-33.92530",
    );
  });

  it("drops a query or hash even from a url that is not absolute", async () => {
    await answerClientErrorReport(
      makeRequest({ ...VALID_REPORT, url: "/map#map=18/1/2" }),
    );
    await answerClientErrorReport(
      makeRequest({ ...VALID_REPORT, url: "/map?x=1#y" }),
    );

    expect(consoleErrorSpy).toHaveBeenNthCalledWith(
      1,
      "[client-error]",
      expect.objectContaining({ url: "/map" }),
    );
    expect(consoleErrorSpy).toHaveBeenNthCalledWith(
      2,
      "[client-error]",
      expect.objectContaining({ url: "/map" }),
    );
  });

  it("strips control characters from logged fields before writing to Workers Logs", async () => {
    const response = await answerClientErrorReport(
      makeRequest({
        message: "boom\nFAKE LOG LINE: [client-error] injected",
        stack: "Error: boom\r\n at foo",
        url: "https://mapcairn.org/\tinjected",
        source: "error",
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[client-error]",
      expect.objectContaining({
        message: "boom FAKE LOG LINE: [client-error] injected",
        stack: "Error: boom   at foo",
        url: "https://mapcairn.org/ injected",
      }),
    );
  });

  it("also strips C1 control characters and the Unicode line and paragraph separators", async () => {
    const response = await answerClientErrorReport(
      makeRequest({
        message: "a\u0085b\u009fc",
        stack: "d\u2028e\u2029f",
        url: "https://mapcairn.org/g\u0080h",
        source: "error",
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[client-error]",
      expect.objectContaining({
        message: "a b c",
        stack: "d e f",
        url: "https://mapcairn.org/g h",
      }),
    );
  });

  it("leaves a no-break space, accented letters and ordinary text unchanged", async () => {
    const text = "caf\u00e9\u00a0\u00a1 map \u2014 ok \u00a0\u00a0";
    const response = await answerClientErrorReport(
      makeRequest({ message: text, stack: text, url: "/map", source: "error" }),
    );

    expect(response.status).toBe(204);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[client-error]",
      expect.objectContaining({ message: text, stack: text }),
    );
  });

  describe("checks in a fixed order, so the cheapest refusal answers first", () => {
    const BAD_ORIGIN = { Origin: "https://evil.example.com" };
    const TOO_LONG = {
      "Content-Length": String(CLIENT_ERROR_REPORT_MAX_BODY_BYTES + 1),
    };

    it("answers a foreign Origin before it looks at the length", async () => {
      const response = await answerClientErrorReport(
        makeRequest(VALID_REPORT, "POST", undefined, {
          ...BAD_ORIGIN,
          ...TOO_LONG,
        }),
      );

      expect(response.status).toBe(403);
    });

    it("answers a foreign Origin before it asks for a length", async () => {
      const response = await answerClientErrorReport(
        makeRequest(VALID_REPORT, "POST", undefined, BAD_ORIGIN, {
          omitContentLength: true,
        }),
      );

      expect(response.status).toBe(403);
    });

    it("answers a size over the limit before it reads a body that would not parse", async () => {
      const response = await answerClientErrorReport(
        makeRequest(undefined, "POST", "not json", TOO_LONG),
      );

      expect(response.status).toBe(413);
    });

    it("answers a missing length before it reads a body that would not parse", async () => {
      const response = await answerClientErrorReport(
        makeRequest(undefined, "POST", "not json", undefined, {
          omitContentLength: true,
        }),
      );

      expect(response.status).toBe(411);
    });
  });
});
