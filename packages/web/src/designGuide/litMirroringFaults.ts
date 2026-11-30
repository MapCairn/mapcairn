// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { IconMirroring } from "./iconMirroring";

/** A Lit icon constant from `icons.generated`, such as `ARROW_LEFT_ICON`. */
const LIT_ICON = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)_ICON\b/g;

/** The Phosphor name of a Lit icon constant: `ARROW_LEFT` is `ArrowLeft`. */
export function phosphorName(constant: string): string {
  return constant
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join("");
}

/** The Phosphor names of the Lit icons a source file uses. */
export function litIconNames(source: string): string[] {
  return [...codeOnly(source).matchAll(LIT_ICON)].map((match) =>
    phosphorName(match[1] ?? ""),
  );
}

/** `source` without its imports, comments and string literals, which name icons without using them. */
function codeOnly(source: string): string {
  return source
    .replace(/import[^;]*;/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/"[^"\n]*"/g, '""');
}

/** The text of the braces around `index`, or null when it sits in none. */
function enclosingObject(code: string, index: number): string | null {
  let depth = 0;
  let start = -1;
  for (let at = index; at >= 0; at -= 1) {
    if (code[at] === "}") {
      depth += 1;
    } else if (code[at] === "{") {
      if (depth === 0) {
        start = at;
        break;
      }
      depth -= 1;
    }
  }
  if (start === -1) {
    return null;
  }
  depth = 0;
  for (let at = start; at < code.length; at += 1) {
    if (code[at] === "{") {
      depth += 1;
    } else if (code[at] === "}") {
      depth -= 1;
      if (depth === 0) {
        return code.slice(start, at + 1);
      }
    }
  }
  return null;
}

/**
 * What is wrong with the way a Lit template or element draws icons, one line
 * each, by the same decisions the React check holds (`ICON_MIRRORING`). A Lit
 * icon is passed to a template as `icon: X_ICON` in an options object, which
 * takes `mirrorInRtl` beside it: an icon decided `mirrors` must have it, one
 * decided `fixed` must not have it set to `true`, and a `mirrors` icon used any
 * other way cannot be checked, so it is reported.
 */
export function litMirroringFaults(
  source: string,
  decisions: Readonly<Record<string, IconMirroring>>,
): string[] {
  const code = codeOnly(source);
  const faults: string[] = [];
  for (const match of code.matchAll(LIT_ICON)) {
    const name = phosphorName(match[1] ?? "");
    const decision = decisions[name]?.decision;
    if (decision === undefined) {
      continue;
    }
    const before = code.slice(0, match.index).trimEnd();
    const asOption = before.endsWith("icon:");
    const options = asOption ? enclosingObject(code, match.index) : null;
    const passes = options !== null && /\bmirrorInRtl\b/.test(options);
    const flips =
      options !== null && !/mirrorInRtl\s*:\s*false\b/.test(options);
    if (decision === "mirrors" && !(passes && flips)) {
      faults.push(
        asOption
          ? `${name} is drawn without mirrorInRtl`
          : `${name} is used outside an options object's icon`,
      );
    }
    if (
      decision === "fixed" &&
      options !== null &&
      /mirrorInRtl\s*:\s*true\b/.test(options)
    ) {
      faults.push(`${name} is fixed but drawn with mirrorInRtl`);
    }
  }
  return faults;
}
