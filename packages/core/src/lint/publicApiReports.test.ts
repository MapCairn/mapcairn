// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  declaredProps,
  isInternalExport,
  isPublicExport,
  type ReadReport,
} from "./publicApiReports";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Reads the repository's own reports. */
const read: ReadReport = (file) => {
  const full = path.join(REPO, file);
  return existsSync(full) ? readFileSync(full, "utf8") : undefined;
};

/** A reader over one made-up report, whatever the entry point. */
function reading(report: string): ReadReport {
  return () => report;
}

describe("isPublicExport", () => {
  it("accepts a function, an interface and a constant a package exports", () => {
    expect(isPublicExport(read, "@mapcairn/map", "defineMapCairnElement")).toBe(
      true,
    );
    expect(isPublicExport(read, "@mapcairn/map", "MapCairnMapElement")).toBe(
      true,
    );
    expect(isPublicExport(read, "@mapcairn/theme", "tokens")).toBe(true);
  });

  it("rejects a name the package does not export, and one that only another package exports", () => {
    expect(isPublicExport(read, "@mapcairn/map", "NoSuchName")).toBe(false);
    expect(isPublicExport(read, "@mapcairn/map", "MapView")).toBe(false);
    expect(
      isPublicExport(read, "@mapcairn/core", "defineMapCairnElement"),
    ).toBe(false);
  });

  it("takes the names of the three re-exported packages for the umbrella's root", () => {
    expect(isPublicExport(read, "@mapcairn/sdk", "defineMapCairnElement")).toBe(
      true,
    );
    expect(isPublicExport(read, "@mapcairn/sdk", "createFakeServices")).toBe(
      true,
    );
    expect(isPublicExport(read, "@mapcairn/sdk", "NoSuchName")).toBe(false);
  });

  it("takes an umbrella subpath for the package it mirrors only", () => {
    expect(
      isPublicExport(read, "@mapcairn/sdk/theme", "createThemeStylesheet"),
    ).toBe(true);
    expect(
      isPublicExport(read, "@mapcairn/sdk/core", "defineMapCairnElement"),
    ).toBe(false);
    expect(
      isPublicExport(
        read,
        "@mapcairn/sdk/adapter-maplibre",
        "createMapLibreMapAdapter",
      ),
    ).toBe(true);
  });

  it("takes the bundle's subpath from the umbrella's own report, as it mirrors no package", () => {
    expect(isPublicExport(read, "@mapcairn/sdk/browser", "mountMap")).toBe(
      true,
    );
    expect(
      isPublicExport(read, "@mapcairn/sdk/browser", "defineMapCairnElement"),
    ).toBe(true);
    expect(
      isPublicExport(read, "@mapcairn/sdk/browser", "defineMapElement"),
    ).toBe(false);
    expect(
      isPublicExport(read, "@mapcairn/sdk/browser", "createMapLibreMapAdapter"),
    ).toBe(false);
  });

  it("takes a subpath of a package from its own report", () => {
    expect(
      isPublicExport(
        read,
        "@mapcairn/core/contracts",
        "runSearchProviderContract",
      ),
    ).toBe(true);
    expect(
      isPublicExport(read, "@mapcairn/core", "runSearchProviderContract"),
    ).toBe(false);
  });

  it("rejects every name of an entry point that has no report", () => {
    expect(
      isPublicExport(read, "@mapcairn/sdk/nowhere", "defineMapCairnElement"),
    ).toBe(false);
    expect(
      isPublicExport(read, "not-a-mapcairn-package", "defineMapCairnElement"),
    ).toBe(false);
  });

  it("reads each way a report exports a name", () => {
    const report = [
      "export declare const A = 1;",
      "export abstract class B {}",
      "export type C = string;",
      "export { D }",
      "export { E as F, type G }",
    ].join("\n");
    const names = ["A", "B", "C", "D", "F", "G", "E"];
    expect(
      names.filter((name) =>
        isPublicExport(reading(report), "@mapcairn/map", name),
      ),
    ).toEqual(["A", "B", "C", "D", "F", "G"]);
  });
});

describe("isInternalExport", () => {
  it("is true for a name a report tags @internal, in any declaration form", () => {
    const report = [
      "// @internal",
      "export class A {}",
      "",
      "// @internal (undocumented)",
      "export declare function B(): void;",
      "",
      "// Warning: (ae-forgotten-export) something",
      "//",
      "// @internal",
      "export const C = 1;",
    ].join("\n");
    for (const name of ["A", "B", "C"]) {
      expect(
        isInternalExport(reading(report), "@mapcairn/core", name),
        name,
      ).toBe(true);
    }
  });

  it("is false for a public or @beta name, a name the report lacks and one whose name only starts the same", () => {
    const report = [
      "// @public",
      "export class A {}",
      "",
      "// @beta",
      "export class B {}",
      "",
      "// @internal",
      "export class AB {}",
    ].join("\n");
    for (const name of ["A", "B", "Missing"]) {
      expect(
        isInternalExport(reading(report), "@mapcairn/core", name),
        name,
      ).toBe(false);
    }
  });

  it("takes the name literally, so a name with a pattern character matches nothing else", () => {
    const report = ["// @internal", "export class AXB {}"].join("\n");
    for (const name of ["A.B", "*", "A|B", "(", ""]) {
      expect(
        isInternalExport(reading(report), "@mapcairn/core", name),
        name,
      ).toBe(false);
    }
  });

  it("reads the committed reports, by entry point", () => {
    expect(isInternalExport(read, "@mapcairn/core", "surfaceReducer")).toBe(
      true,
    );
    expect(isInternalExport(read, "@mapcairn/sdk", "surfaceReducer")).toBe(
      true,
    );
    expect(isInternalExport(read, "@mapcairn/core", "createFakeServices")).toBe(
      false,
    );
    expect(isInternalExport(read, "@mapcairn/map", "surfaceReducer")).toBe(
      false,
    );
  });
});

describe("declaredProps", () => {
  it("lists the members of a component's props interface", () => {
    const props = declaredProps(
      reading(
        [
          "export interface WidgetProps {",
          "    readonly basemap: string;",
          "    onViewChange?: () => void;",
          "}",
        ].join("\n"),
      ),
      "@mapcairn/map",
      "Widget",
    );
    expect(props).toContain("basemap");
    expect(props).toContain("onViewChange");
    expect(props).not.toContain("bogus");
  });

  it("is undefined for a component with no props interface in the report", () => {
    expect(declaredProps(read, "@mapcairn/map", "NoSuchName")).toBeUndefined();
  });
});
