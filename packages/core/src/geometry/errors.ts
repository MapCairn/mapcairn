// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMessageCatalog } from "../messages/createMessageCatalog";
import { EN_US_CATALOG } from "../messages/en-US";
import { formatMessage } from "../messages/formatMessage";
import { errorOptions, type PortErrorOptions } from "../ports/errors";
import type { Message } from "../ports/messages";

/**
 * Why a geometry operation refused its input: the input is not valid GeoJSON
 * or WKT (`invalid`), it holds no coordinates where the operation needs some
 * (`empty`), or it is a kind of shape the operation does not handle
 * (`unsupported`).
 */
export type GeometryErrorKind = "invalid" | "empty" | "unsupported";

const ENGLISH = createMessageCatalog("en-US", EN_US_CATALOG);

/** The only error the geometry helpers throw. */
export class GeometryError extends Error {
  /** Which rule the input broke: `invalid`, `empty` or `unsupported`. */
  readonly kind: GeometryErrorKind;

  /**
   * What went wrong as a message to format with the active catalog, when the
   * fault is one a person can act on (a fault in WKT text they typed or
   * opened). `message` carries the same words in English, for logs.
   */
  readonly description: Message | undefined;

  constructor(
    kind: GeometryErrorKind,
    message?: string | Message,
    options?: PortErrorOptions,
  ) {
    super(
      typeof message === "object"
        ? formatMessage(ENGLISH, message)
        : (message ?? `The geometry was refused: ${kind}.`),
      errorOptions(options),
    );
    this.name = "GeometryError";
    this.kind = kind;
    this.description = typeof message === "object" ? message : undefined;
  }
}
