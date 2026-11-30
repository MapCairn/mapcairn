// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_ICONS } from "./appIcons";
import { ICON_MIRRORING } from "./iconMirroring";
import {
  litIconNames,
  litMirroringFaults,
  phosphorName,
} from "./litMirroringFaults";
import { mirroringFaults } from "./mirroringFaults";

/** The source files whose icons the decisions cover: the SDK's UI and the host, less the style guide's own list and tests. */
function sources(): { file: string; source: string }[] {
  const roots = [
    path.join(__dirname, "../../../map/src"),
    path.join(__dirname, ".."),
  ];
  return roots.flatMap((root) =>
    readdirSync(root, { recursive: true })
      .map(String)
      .filter(
        (file) =>
          /\.tsx$/.test(file) &&
          !/\.(test|spec)\.tsx$/.test(file) &&
          !file.endsWith("appIcons.ts"),
      )
      .map((file) => ({
        file: path.join(root, file),
        source: readFileSync(path.join(root, file), "utf8"),
      })),
  );
}

/** The Lit templates and elements, which draw icons as `X_ICON` constants in options objects. */
function litSources(): { file: string; source: string }[] {
  const root = path.join(__dirname, "../../../map/src");
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter(
      (file) =>
        /\.ts$/.test(file) &&
        !/\.(test|spec)\.ts$/.test(file) &&
        !file.endsWith("icons.generated.ts"),
    )
    .map((file) => ({
      file: path.join(root, file),
      source: readFileSync(path.join(root, file), "utf8"),
    }));
}

describe("ICON_MIRRORING", () => {
  it("decides every icon the app imports, and nothing else", () => {
    expect(Object.keys(ICON_MIRRORING).sort()).toEqual(
      Object.keys(APP_ICONS).sort(),
    );
  });

  it("gives a reason for each decision", () => {
    for (const [name, { reason }] of Object.entries(ICON_MIRRORING)) {
      expect(reason.trim(), name).not.toBe("");
    }
  });

  it("mirrors the icons that point along the reading direction", () => {
    const mirrored = Object.entries(ICON_MIRRORING)
      .filter(([, { decision }]) => decision === "mirrors")
      .map(([name]) => name);
    expect(mirrored.sort()).toEqual([
      "ArrowLeft",
      "ArrowUUpLeft",
      "ArrowUUpRight",
      "CaretLeft",
      "CaretRight",
    ]);
  });

  it("is followed everywhere the code draws an icon", () => {
    const faults = sources().flatMap(({ file, source }) =>
      mirroringFaults(source, ICON_MIRRORING).map(
        (fault) => `${path.basename(file)}: ${fault}`,
      ),
    );
    expect(faults).toEqual([]);
  });

  it("is followed everywhere a Lit template or element draws an icon", () => {
    const lit = litSources();
    expect(
      lit.some(({ source }) => /\bARROW_LEFT_ICON\b/.test(source)),
      "the scan reads the Lit sources",
    ).toBe(true);
    const faults = lit.flatMap(({ file, source }) =>
      litMirroringFaults(source, ICON_MIRRORING).map(
        (fault) => `${path.basename(file)}: ${fault}`,
      ),
    );
    expect(faults).toEqual([]);
  });

  it("fails when the Lit back button stops mirroring", () => {
    const card = litSources().find(({ file }) =>
      file.endsWith("FeatureCardElement.ts"),
    );
    const broken = (card?.source ?? "").replace(/mirrorInRtl: true,/, "");
    expect(broken).not.toBe(card?.source);
    expect(litMirroringFaults(broken, ICON_MIRRORING)).toEqual([
      "ArrowLeft is drawn without mirrorInRtl",
    ]);
  });
});

describe("litMirroringFaults", () => {
  const table = {
    ArrowLeft: { decision: "mirrors", reason: "Back." },
    Gear: { decision: "fixed", reason: "Cog." },
  } as const;

  it("accepts an icon drawn as decided", () => {
    const source = `
      import { ARROW_LEFT_ICON, GEAR_ICON } from "./icons.generated";
      a(buttonTemplate({ label: "x", icon: ARROW_LEFT_ICON, mirrorInRtl: true, onClick: () => go({ a: 1 }) }));
      b(buttonTemplate({ label: "y", icon: GEAR_ICON, onClick }));`;
    expect(litMirroringFaults(source, table)).toEqual([]);
  });

  it("reports a mirroring icon drawn without mirrorInRtl, or with it off", () => {
    expect(
      litMirroringFaults("f({ icon: ARROW_LEFT_ICON, label: x });", table),
    ).toEqual(["ArrowLeft is drawn without mirrorInRtl"]);
    expect(
      litMirroringFaults(
        "f({ icon: ARROW_LEFT_ICON, mirrorInRtl: false });",
        table,
      ),
    ).toEqual(["ArrowLeft is drawn without mirrorInRtl"]);
  });

  it("takes a mirrorInRtl that a wrapper passes on", () => {
    expect(
      litMirroringFaults(
        "f({ icon: ARROW_LEFT_ICON, mirrorInRtl: flip });",
        table,
      ),
    ).toEqual([]);
    expect(
      litMirroringFaults("f({ icon: ARROW_LEFT_ICON, mirrorInRtl });", table),
    ).toEqual([]);
  });

  it("reports a fixed icon drawn with mirrorInRtl", () => {
    expect(
      litMirroringFaults("f({ icon: GEAR_ICON, mirrorInRtl: true });", table),
    ).toEqual(["Gear is fixed but drawn with mirrorInRtl"]);
  });

  it("reports a mirroring icon used where the check cannot see its options", () => {
    expect(
      litMirroringFaults("const back = ARROW_LEFT_ICON; draw(back);", table),
    ).toEqual(["ArrowLeft is used outside an options object's icon"]);
    expect(
      litMirroringFaults("const x = busy ? SPINNER : ARROW_LEFT_ICON;", table),
    ).toEqual(["ArrowLeft is used outside an options object's icon"]);
  });

  it("reads only the options object the icon sits in", () => {
    expect(
      litMirroringFaults(
        "f({ icon: ARROW_LEFT_ICON }); g({ mirrorInRtl: true });",
        table,
      ),
    ).toEqual(["ArrowLeft is drawn without mirrorInRtl"]);
  });

  it("ignores an icon named only in an import, a comment or a string, and an icon with no decision", () => {
    const source = `import { ARROW_LEFT_ICON } from "x";\n// ARROW_LEFT_ICON\nconst s = "ARROW_LEFT_ICON"; f({ icon: OTHER_ICON });`;
    expect(litMirroringFaults(source, table)).toEqual([]);
  });
});

describe("phosphorName and litIconNames", () => {
  it("turn an icon constant into the Phosphor name", () => {
    expect(phosphorName("ARROW_LEFT")).toBe("ArrowLeft");
    expect(phosphorName("ARROW_U_UP_LEFT")).toBe("ArrowUUpLeft");
    expect(phosphorName("X")).toBe("X");
  });

  it("lists the icons a source draws", () => {
    expect(
      litIconNames("f({ icon: GEAR_ICON }); g(ARROW_LEFT_ICON); // X_ICON"),
    ).toEqual(["Gear", "ArrowLeft"]);
  });
});

describe("mirroringFaults", () => {
  const table = {
    CaretRight: { decision: "mirrors", reason: "Next." },
    MagnifyingGlass: { decision: "fixed", reason: "Pictogram." },
  } as const;

  it("accepts an icon drawn as decided", () => {
    const source = `
      import { CaretRight, MagnifyingGlass } from "@phosphor-icons/react";
      <Icon icon={CaretRight} mirrorInRtl />;
      <IconButton label={t("x", {})} icon={MagnifyingGlass} onClick={() => go(a > b)} />;`;
    expect(mirroringFaults(source, table)).toEqual([]);
  });

  it("reports a mirroring icon drawn without mirrorInRtl", () => {
    expect(
      mirroringFaults("<IconButton label={x} icon={CaretRight} />", table),
    ).toEqual([expect.stringContaining("CaretRight is drawn without")]);
  });

  it("reports a fixed icon drawn with mirrorInRtl", () => {
    expect(
      mirroringFaults("<Icon icon={MagnifyingGlass} mirrorInRtl />", table),
    ).toEqual(["MagnifyingGlass is fixed but drawn with mirrorInRtl"]);
  });

  it("reports a mirroring icon used where the check cannot see its props", () => {
    expect(
      mirroringFaults("const NEXT = CaretRight; <Icon icon={NEXT} />", table),
    ).toEqual(["CaretRight is used outside an icon component's props"]);
    expect(mirroringFaults("<CaretRight />", table)).toEqual([
      "CaretRight is used outside an icon component's props",
    ]);
  });

  it("lets a wrapper pass mirrorInRtl on without deciding", () => {
    expect(
      mirroringFaults(
        "<Icon icon={busy ? MagnifyingGlass : CaretRight} mirrorInRtl={flip} />",
        table,
      ),
    ).toEqual([]);
  });

  it("ignores an icon named only in an import or a comment", () => {
    const source = `import { CaretRight } from "@phosphor-icons/react";\n// ChevronRight\n/** ChevronRight */`;
    expect(mirroringFaults(source, table)).toEqual([]);
  });
});
