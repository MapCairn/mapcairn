// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useDocumentDirection } from "./useDocumentDirection";

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

describe("useDocumentDirection", () => {
  it("reads the direction of the page, left to right when it names none", () => {
    expect(renderHook(() => useDocumentDirection()).result.current).toBe("ltr");
    document.documentElement.dir = "rtl";
    expect(renderHook(() => useDocumentDirection()).result.current).toBe("rtl");
  });

  it("follows the page when its direction changes", async () => {
    const { result } = renderHook(() => useDocumentDirection());

    await act(async () => {
      document.documentElement.dir = "rtl";
    });
    expect(result.current).toBe("rtl");

    await act(async () => {
      document.documentElement.dir = "ltr";
    });
    expect(result.current).toBe("ltr");
  });
});
