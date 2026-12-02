// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act } from "@testing-library/react";
import { Suspense, startTransition, use, useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { renderChrome } from "../MapChrome/chromeTestHarness";
import { Sheet } from "./Sheet";

const NEVER = new Promise<never>(() => {});

beforeAll(async () => {
  await privateElements.define();
});

describe("Sheet when a render is not committed", () => {
  it("clears the sheet edge through the publisher that was committed, not one from a render that was thrown away", async () => {
    const committed = vi.fn();
    const discarded = vi.fn();
    let propose: (next: (top: number | null) => void) => void = () => {};
    let abandon: () => void = () => {};

    function Suspender({ suspended }: { suspended: boolean }) {
      if (suspended) {
        use(NEVER);
      }
      return null;
    }
    function Harness() {
      const [publishSheetTop, setPublishSheetTop] = useState<
        (top: number | null) => void
      >(() => committed);
      const [abandoned, setAbandoned] = useState(false);
      propose = (next) => setPublishSheetTop(() => next);
      abandon = () => setAbandoned(true);
      return (
        <>
          <Sheet
            id="map-options-sheet"
            open
            title="Map options"
            onClose={vi.fn()}
            detent="half"
            onDetentChange={vi.fn()}
            layout="sheet"
            viewportHeight={800}
            publishSheetTop={publishSheetTop}
            publishSheetDetent={vi.fn()}
            publishPanelEdge={vi.fn()}
          />
          <Suspender suspended={abandoned} />
        </>
      );
    }

    const view = renderChrome(
      <Suspense fallback={null}>
        <Harness />
      </Suspense>,
      { map: null },
    );
    await act(async () => {
      startTransition(() => {
        propose(discarded);
        abandon();
      });
    });
    view.unmount();

    expect(discarded).not.toHaveBeenCalled();
    expect(committed).toHaveBeenLastCalledWith(null);
  });
});
