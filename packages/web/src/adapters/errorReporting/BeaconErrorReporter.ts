// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  CLIENT_ERROR_REPORT_MAX_FIELD_LENGTH,
  CLIENT_ERROR_REPORT_PATH,
} from "../../constants/clientErrorReporting";

/** Distinguishes an uncaught script error from an unhandled promise rejection in a report. */
export type ClientErrorSource = "error" | "unhandledrejection";

/** Body POSTed to `/log-error`, matching that route's `clientErrorReportSchema`. */
interface ClientErrorReport {
  readonly message: string;
  readonly stack?: string;
  readonly url: string;
  readonly source: ClientErrorSource;
}

/** The slice of `window` the reporter reads and listens to. */
export interface ErrorReportingWindow {
  readonly location: { readonly origin: string; readonly pathname: string };
  readonly navigator: {
    readonly sendBeacon?: (url: string, data: Blob) => boolean;
  };
  fetch(input: string, init: RequestInit): Promise<unknown>;
  addEventListener(
    type: "error" | "unhandledrejection",
    listener: (event: Event) => void,
  ): void;
  removeEventListener(
    type: "error" | "unhandledrejection",
    listener: (event: Event) => void,
  ): void;
}

/** Options for {@link BeaconErrorReporter}. */
export interface BeaconErrorReporterOptions {
  /** Returns the window. Called on every report. Defaults to `globalThis.window`. */
  readonly getWindow?: () => ErrorReportingWindow | undefined;
}

/**
 * The most reports one page load sends. A render loop can throw the same or
 * slightly different errors many times a second; past this point further
 * reports add log noise, not information.
 */
export const MAX_REPORTS_PER_PAGE = 5;

function defaultWindow(): ErrorReportingWindow | undefined {
  return typeof window === "undefined"
    ? undefined
    : (window as unknown as ErrorReportingWindow);
}

/**
 * What a browser reports for an error in a script from another origin: the
 * message is blanked and there is no file, line or stack, so nobody can act on it.
 */
const OPAQUE_CROSS_ORIGIN_MESSAGE = /^Script error\.?$/;

/** Used when an error has no message and no name of its own. */
const FALLBACK_MESSAGE = "Error";

/**
 * The text to report for an error. The route requires a non-empty message, so
 * an empty one (`new Error()`, `reject("")`) is named by the error's `name`,
 * or by {@link FALLBACK_MESSAGE}, rather than lost.
 */
function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message !== "") {
    return message;
  }
  return error instanceof Error && error.name !== ""
    ? error.name
    : FALLBACK_MESSAGE;
}

/**
 * A web address in an error's text, up to a space or the next address. A
 * quotation mark or a bracket ends it only where nothing else follows, because
 * an address can hold one before its hash.
 */
const ADDRESS =
  /https?:\/\/(?:(?!https?:\/\/)\S)*(?!https?:\/\/)[^\s"'`<>()]/gi;

/**
 * Cuts from each address in a text what can hold a position: the query and
 * hash of an address on this site, and everything after the origin of any
 * other, because the path of a tile or a route is a place.
 */
function withoutPlaces(value: string, origin: string): string {
  return value.replace(ADDRESS, (address) =>
    address.startsWith(`${origin}/`)
      ? (address.split(/[?#]/, 1)[0] as string)
      : (/^https?:\/\/[^/?#]+/i.exec(address)?.[0] ?? ""),
  );
}

function truncate(value: string): string {
  return value.length > CLIENT_ERROR_REPORT_MAX_FIELD_LENGTH
    ? value.slice(0, CLIENT_ERROR_REPORT_MAX_FIELD_LENGTH)
    : value;
}

/**
 * Sends client errors to `/log-error`, so they reach Cloudflare Workers Logs.
 *
 * @remarks Prefers `navigator.sendBeacon`, which queues the send and is not
 *   canceled by page unload (some errors happen moments before the page goes
 *   away), and falls back to `fetch` with `keepalive`. Every field is cut to
 *   the length the route accepts. The page address is sent as origin and path
 *   only: the hash holds the map view, which after Locate me is the user's
 *   position, and the query is never needed to find a fault. An address in
 *   the message or the stack is cut the same way, and one on another origin,
 *   such as a tile's, to its origin. Each distinct
 *   error (message and stack) is sent once, and one reporter sends at most
 *   {@link MAX_REPORTS_PER_PAGE} reports, so the app keeps one per page load. A
 *   bare "Script error." with no stack, which a browser gives for an error in
 *   another origin's script, is dropped: it names no file or line. Reporting never throws: a failure here
 *   must not become a second uncaught error that re-enters the listeners. Without
 *   a window it does nothing.
 */
export class BeaconErrorReporter {
  readonly #getWindow: () => ErrorReportingWindow | undefined;
  /** Message and stack of every error already sent, so each is sent once. */
  readonly #sent = new Set<string>();

  constructor({ getWindow = defaultWindow }: BeaconErrorReporterOptions = {}) {
    this.#getWindow = getWindow;
  }

  /** Reports one error. Never throws. */
  report(error: unknown, source: ClientErrorSource): void {
    try {
      const target = this.#getWindow();
      if (!target) {
        return;
      }
      const { origin, pathname } = target.location;
      const message = withoutPlaces(messageOf(error), origin);
      const rawStack = error instanceof Error ? error.stack : undefined;
      const stack =
        rawStack === undefined ? undefined : withoutPlaces(rawStack, origin);
      if (stack === undefined && OPAQUE_CROSS_ORIGIN_MESSAGE.test(message)) {
        return;
      }
      const key = JSON.stringify([message, stack]);
      if (this.#sent.has(key) || this.#sent.size >= MAX_REPORTS_PER_PAGE) {
        return;
      }
      this.#sent.add(key);
      const report: ClientErrorReport = {
        message: truncate(message),
        stack: stack === undefined ? undefined : truncate(stack),
        url: truncate(`${origin}${pathname}`),
        source,
      };
      const body = JSON.stringify(report);
      const sentViaBeacon = target.navigator.sendBeacon?.(
        CLIENT_ERROR_REPORT_PATH,
        new Blob([body], { type: "application/json" }),
      );
      if (!sentViaBeacon) {
        void target
          .fetch(CLIENT_ERROR_REPORT_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: true,
          })
          .catch(() => undefined);
      }
    } catch {
      // Reporting must never throw; see the class remarks.
    }
  }

  /**
   * Reports uncaught script errors and unhandled promise rejections until the
   * returned function is called.
   *
   * @remarks The listeners are added without the capture flag, so, like
   *   `window.onerror`, they see script errors only, not resource failures
   *   such as a missing tile image, which do not bubble to the window.
   */
  install(): () => void {
    const target = this.#getWindow();
    if (!target) {
      return () => undefined;
    }
    const onError = (event: Event) => {
      const errorEvent = event as ErrorEvent;
      this.report(errorEvent.error ?? errorEvent.message, "error");
    };
    const onRejection = (event: Event) => {
      this.report(
        (event as PromiseRejectionEvent).reason,
        "unhandledrejection",
      );
    };
    target.addEventListener("error", onError);
    target.addEventListener("unhandledrejection", onRejection);
    return () => {
      target.removeEventListener("error", onError);
      target.removeEventListener("unhandledrejection", onRejection);
    };
  }
}
