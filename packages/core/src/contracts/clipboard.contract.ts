// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { ClipboardResult, ClipboardWriter } from "../ports/clipboard";

/** The reasons a copy can fail, as the port defines them. */
export type ClipboardContractFailure = Extract<
  ClipboardResult,
  { ok: false }
>["kind"];

/**
 * How the clipboard contract scripts a port. A real adapter implements these
 * by mocking `navigator.clipboard` and, for the fallback path, `execCommand`.
 */
export interface ClipboardControls {
  /** Makes every later copy succeed. */
  willSucceed(): void;
  /** Makes every later copy fail the way `reason` describes. */
  willFail(reason: ClipboardContractFailure): void;
  /** The text of every copy that succeeded, oldest first. */
  written(): readonly string[];
}

/** One clipboard port under test, with its controls. */
export interface ClipboardSubject {
  /** The clipboard under test. */
  readonly clipboard: ClipboardWriter;
  /** How the contract scripts it. */
  readonly controls: ClipboardControls;
}

const FAILURES: readonly ClipboardContractFailure[] = [
  "denied",
  "unsupported",
  "failed",
];

/**
 * Runs the shared behavioral suite for a `ClipboardWriter`. Every test
 * calls `create` for a fresh subject.
 */
export function runClipboardContract(
  name: string,
  create: () => ClipboardSubject,
): void {
  describe(`ClipboardWriter contract: ${name}`, () => {
    it("resolves ok and writes the text when the copy succeeds", async () => {
      const { clipboard, controls } = create();
      controls.willSucceed();
      const result = await clipboard.writeText(
        "https://example.org/#map=12/-33.9/18.4",
      );
      expect(result).toEqual({ ok: true });
      expect(controls.written().at(-1)).toBe(
        "https://example.org/#map=12/-33.9/18.4",
      );
    });

    it("copies empty text without rejecting", async () => {
      const { clipboard, controls } = create();
      controls.willSucceed();
      await expect(clipboard.writeText("")).resolves.toHaveProperty("ok");
    });

    for (const kind of FAILURES) {
      it(`resolves a ${kind} failure with its kind instead of rejecting`, async () => {
        const { clipboard, controls } = create();
        controls.willFail(kind);
        const result = await clipboard.writeText("text");
        expect(result).toEqual({ ok: false, kind });
        expect(controls.written()).not.toContain("text");
      });
    }

    it("always resolves a ClipboardResult", async () => {
      const { clipboard, controls } = create();
      for (const arrange of [
        () => controls.willSucceed(),
        () => controls.willFail("denied"),
      ]) {
        arrange();
        const result = await clipboard.writeText("text");
        expect(typeof result.ok).toBe("boolean");
        if (!result.ok) {
          expect(FAILURES).toContain(result.kind);
        }
      }
    });
  });
}
