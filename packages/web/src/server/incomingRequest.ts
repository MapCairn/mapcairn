// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** What a test says about the request a server receives. */
export interface IncomingRequestInit {
  readonly method?: string;
  readonly body?: string;
  /** Headers as they arrive over the wire, `Origin` and `Content-Length` included. */
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * A `Request` whose headers read as a server receives them. The test
 * environment's `Request` drops the headers a browser may not set on an
 * outgoing request (`Origin` and `Content-Length` among them), which is the
 * wrong restriction for a handler that reads an incoming one.
 */
export function incomingRequest(
  url: string,
  { method = "POST", body, headers = {} }: IncomingRequestInit = {},
): Request {
  const request = new Request(url, { method, body });
  const arrived = new Map(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
  );
  const received = new Proxy(request.headers, {
    get(target, property) {
      if (property === "get") {
        return (name: string) => arrived.get(name.toLowerCase()) ?? null;
      }
      const value = Reflect.get(target, property);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  Object.defineProperty(request, "headers", { value: received });
  return request;
}
