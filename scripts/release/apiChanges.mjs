// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { SDK_PACKAGES } from "../sdkPackages.mjs";

/**
 * @typedef {object} ReportEntry
 * @property {string} name The exported name, or the first line when no name is found.
 * @property {string[]} lines The declaration lines, without comments.
 * @property {string[]} tags The `// @tag` comment lines in the entry.
 * @property {boolean} beta Whether the export itself is `@beta`: every block of it carries the tag in front of its declaration.
 * @property {string[]} stable The declaration lines without those of a `@beta` member, in order.
 * @property {string[]} stableMembers The names of the stable members at the top level of the declaration.
 * @property {string[]} betaMembers The names of the `@beta` members at the top level of the declaration.
 */

/**
 * @typedef {object} ApiChange
 * @property {"added" | "removed" | "changed" | "union-member-added" | "union-member-removed" | "enum-member-added" | "gained-internal" | "gained-beta" | "required-member-added"} kind
 * @property {string} name
 * @property {boolean} likelyBreaking Whether `sites/docs/docs/guides/public-api.md` calls this a likely breaking change.
 * @property {string} detail One sentence about what changed.
 */

const DECLARATION =
  /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:default\s+)?(?:const\s+)?(?:function|class|interface|type|enum|const|let|var|namespace)\s+([A-Za-z_$][\w$]*)/;
const NAMED_EXPORT = /^export\s*\{\s*[\w$]+\s+as\s+([\w$]+)\s*\}/;
const TAG = /^\/\/\s*@(public|beta|internal|alpha)\b/;

/** The fenced `ts` block of an API Extractor report, opened and closed. */
const REPORT_FENCE = /```ts\r?\n([\s\S]*?)\r?\n```/;

/**
 * The text of the fenced `ts` block an API Extractor report holds.
 *
 * @param {string} report
 * @returns {string}
 */
function reportBody(report) {
  return REPORT_FENCE.exec(report)?.[1] ?? "";
}

/**
 * Splits a report into its exported entries. Blocks that share a name (the
 * overloads of a function, declarations that merge) are joined into one entry.
 * API Extractor separates the
 * top-level items with a blank line and prints an alias (`const x_2`) with a
 * following `export { x_2 as x }`, which names the entry.
 *
 * @param {string} report
 * @returns {Map<string, ReportEntry>}
 */
export function parseReport(report) {
  /** @type {Map<string, ReportEntry>} */
  const entries = new Map();
  for (const block of reportBody(report).split(/\r?\n\r?\n/)) {
    const all = block.split(/\r?\n/).filter((line) => line.trim() !== "");
    const lines = all.filter((line) => !line.trim().startsWith("//"));
    if (lines.length === 0) {
      continue;
    }
    const tags = all
      .map((line) => line.trim())
      .filter((line) => TAG.test(line));
    const alias = lines.map((line) => NAMED_EXPORT.exec(line)).find(Boolean);
    const declared = DECLARATION.exec(lines[0]);
    const name = alias?.[1] ?? declared?.[1] ?? lines[0].trim();
    const earlier = entries.get(name);
    const split = splitBetaMembers(all);
    entries.set(name, {
      name,
      lines: [
        ...(earlier?.lines ?? []),
        ...lines.map((line) => line.trimEnd()),
      ],
      tags: [...(earlier?.tags ?? []), ...tags],
      beta: (earlier?.beta ?? true) && split.beta,
      stable: [...(earlier?.stable ?? []), ...(split.beta ? [] : split.stable)],
      stableMembers: [
        ...(earlier?.stableMembers ?? []),
        ...(split.beta ? [] : split.stableMembers),
      ],
      betaMembers: [...(earlier?.betaMembers ?? []), ...split.betaMembers],
    });
  }
  return entries;
}

/** The tag that makes an export or a member `@beta`. */
const BETA_TAG = /^\/\/\s*@beta\b/;
/** The name of a member line, after any modifier. */
const MEMBER_NAME =
  /^(?:(?:readonly|static|abstract|protected|get|set)\s+)*(\[[^\]]*\]|"[^"]*"|[\w$]+)\??\s*[:(<]/;

/** The opening and closing brackets that nest a declaration. */
const OPENERS = "({[<";
const CLOSERS = ")}]>";

/**
 * How many brackets (braces, parentheses, square brackets and angle brackets
 * of a generic) a line opens, less how many it closes, leaving out those
 * inside string and template literals and the arrow of a function type.
 *
 * @param {string} line
 * @returns {number}
 */
function nestingChange(line) {
  let change = 0;
  for (const { text, literal } of splitLiterals(line)) {
    if (literal) {
      continue;
    }
    for (const character of text.replaceAll("=>", "")) {
      change += OPENERS.includes(character) ? 1 : 0;
      change -= CLOSERS.includes(character) ? 1 : 0;
    }
  }
  return change;
}

/** A line that ends a member: a semicolon or a comma. */
const ENDS_MEMBER = /[;,]$/;

/**
 * Reads the lines of one report block for `@beta`: whether the export is
 * tagged, and which of its members are, so a member tag can be told from the
 * tag in front of the declaration (it is indented). A member runs from the line
 * after its tag until its brackets are closed again and a line ends it with a
 * semicolon or a comma, so a wrapped parameter list or union stays whole. The
 * closing brace of the declaration ends a last member that has neither (an enum member).
 *
 * @param {string[]} all The lines of the block, comments included, indented as printed.
 * @returns {{ beta: boolean, stable: string[], stableMembers: string[], betaMembers: string[] }}
 */
function splitBetaMembers(all) {
  let beta = false;
  let nextIsBeta = false;
  let depth = 0;
  /** @type {number | null} The depth the `@beta` member being read started at. */
  let memberDepth = null;
  const stable = [];
  const stableMembers = [];
  const betaMembers = [];
  for (const line of all) {
    const text = line.trim();
    if (text.startsWith("//")) {
      if (BETA_TAG.test(text)) {
        beta = beta || (depth === 0 && !/^\s/.test(line));
        nextIsBeta = depth > 0 || /^\s/.test(line);
      }
      continue;
    }
    if (memberDepth !== null && depth === memberDepth && text.startsWith("}")) {
      memberDepth = null;
    }
    if (nextIsBeta) {
      memberDepth = depth;
      nextIsBeta = false;
    }
    const memberName = MEMBER_NAME.exec(text)?.[1];
    if (memberDepth === null) {
      stable.push(line.trimEnd());
    }
    if (depth === 1 && memberName !== undefined) {
      (memberDepth === null ? stableMembers : betaMembers).push(memberName);
    }
    depth += nestingChange(line);
    if (
      memberDepth !== null &&
      depth <= memberDepth &&
      ENDS_MEMBER.test(text)
    ) {
      memberDepth = null;
    }
  }
  return { beta, stable, stableMembers, betaMembers };
}

/** A line that exports one name declared or imported elsewhere, with or without an alias. */
const EXPORT_LINE = /^export\s*\{\s*([\w$]+)(?:\s+as\s+([\w$]+))?\s*\}/;
/** A line that starts an export at the top level of a report. */
const TOP_LEVEL_EXPORT = /^export\b/;
/** A star export of a MapCairn package or one of its subpaths, capturing the package. */
const SDK_STAR_EXPORT =
  /^export\s+\*\s+from\s+["']@mapcairn\/([^/"']+)(?:\/[^"']*)?["']/;
/** The header of a namespace. */
const NAMESPACE_HEADER = /^(?:export\s+)?(?:declare\s+)?namespace\s/;
/** A warning that names a type an entry point uses and does not export. */
const FORGOTTEN_EXPORT =
  /\(ae-forgotten-export\) The symbol "([^"]+)" needs to be exported/g;
/** The id of that warning, wherever a report prints it. */
const FORGOTTEN_EXPORT_ID = /ae-forgotten-export/g;
/** The number API Extractor adds to a name that is already taken. */
const TAKEN_NAME_SUFFIX = /_\d+$/;

/**
 * The names on a line that exports: the declared one, or the local name and
 * the alias of an `export { ... }` line.
 *
 * @param {string} line
 * @returns {string[] | null} Null for any other form of export.
 */
function exportLineNames(line) {
  const declared = DECLARATION.exec(line);
  if (declared !== null) {
    return [declared[1]];
  }
  const listed = EXPORT_LINE.exec(line);
  return listed === null ? null : listed.slice(1).filter(Boolean);
}

/**
 * Every name the declaration in a report entry goes by. A declaration exported
 * under several names is one block, which `parseReport` names after the first
 * alias only.
 *
 * @param {ReportEntry} entry
 * @returns {string[] | null} Null when the names cannot all be told: the entry
 *   exports nothing by name (a block of imports, a module augmentation, part
 *   of a split declaration), or holds a form of export not read here, such as
 *   a star export.
 */
export function declaredNames(entry) {
  const found = entry.lines
    .filter((line) => TOP_LEVEL_EXPORT.test(line))
    .map(exportLineNames);
  if (found.length === 0 || found.includes(null)) {
    return null;
  }
  return found.flatMap((names) => names ?? []);
}

/**
 * Every name through which a report may have given a host a declaration: each
 * export, each type a warning says it uses without exporting (the report does
 * not print that type, so the warning is its only trace) and every word in a
 * namespace, which can list types the report declares nowhere else. A star
 * export of a package whose reports the caller reads adds none, since those
 * list them. A type that only such a hidden type uses is named nowhere, so it
 * is not found.
 *
 * @param {string} report
 * @param {ReadonlySet<string>} readPackages The packages whose reports the
 *   caller reads, by folder name (`core` for `@mapcairn/core`).
 * @returns {string[] | null} Null when the names are not all known: the report
 *   does not hold its whole `ts` block (an empty or cut-off one reads as one
 *   with no exports), or has a forgotten export warning or a form of export
 *   not read here, which includes a star export of any other package.
 */
export function reachableNames(report, readPackages) {
  if (!REPORT_FENCE.test(report)) {
    return null;
  }
  const body = reportBody(report);
  const warned = [...body.matchAll(FORGOTTEN_EXPORT)];
  if (warned.length !== (body.match(FORGOTTEN_EXPORT_ID) ?? []).length) {
    return null;
  }
  const names = warned.flatMap(([, name]) => [
    name,
    name.replace(TAKEN_NAME_SUFFIX, ""),
  ]);
  for (const { lines } of parseReport(report).values()) {
    for (const line of lines) {
      const starred = SDK_STAR_EXPORT.exec(line)?.[1];
      if (
        !TOP_LEVEL_EXPORT.test(line) ||
        (starred !== undefined && readPackages.has(starred))
      ) {
        continue;
      }
      const exported = exportLineNames(line);
      if (exported === null) {
        return null;
      }
      names.push(...exported);
    }
    if (lines.some((line) => NAMESPACE_HEADER.test(line))) {
      names.push(...(lines.join(" ").match(/[\w$]+/g) ?? []));
    }
  }
  return names;
}

/**
 * Splits a union at its top-level bars, so a bar inside brackets, braces,
 * parentheses or generics stays in its member, and so does anything inside a
 * string or template literal (a bar, a bracket, an escaped quote).
 *
 * @param {string} text
 * @returns {string[]}
 */
function unionMembers(text) {
  const members = [];
  let depth = 0;
  let current = "";
  /** @type {string | null} The quote that closes the literal being read. */
  let quote = null;
  let escaped = false;
  for (const character of text) {
    if (quote !== null) {
      current += character;
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }
    if ("\"'`".includes(character)) {
      quote = character;
    } else if ("([{<".includes(character)) {
      depth += 1;
    } else if (")]}>".includes(character) && !current.endsWith("=")) {
      depth -= 1;
    }
    if (character === "|" && depth === 0) {
      members.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  members.push(current.trim());
  return members.filter((member) => member !== "");
}

/**
 * The header (the text before `=`, with its type parameters) and the members
 * of an exported type alias that is a union, or null.
 *
 * @param {ReportEntry} entry
 * @returns {{ header: string, members: string[] } | null}
 */
function unionOf(entry) {
  const text = entry.lines.join(" ");
  const match =
    /^(export\s+type\s+[\w$]+(?:<[^=]*>)?)\s*=\s*([\s\S]*?);?$/.exec(text);
  if (match === null) {
    return null;
  }
  const members = [...new Set(unionMembers(match[2].replace(/;\s*$/, "")))];
  return members.length > 1
    ? { header: match[1].replace(/\s+/g, " "), members }
    : null;
}

/**
 * Lines of `from` that `against` does not hold, counting repeats.
 *
 * @param {string[]} from
 * @param {string[]} against
 * @returns {string[]}
 */
function missingFrom(from, against) {
  const remaining = [...against];
  return from.filter((line) => {
    const index = remaining.indexOf(line);
    if (index === -1) {
      return true;
    }
    remaining.splice(index, 1);
    return false;
  });
}

/**
 * Splits text into the parts outside quotes and the string or template
 * literals (quotes included, an escaped quote kept inside), in order.
 *
 * @param {string} text
 * @returns {Array<{ text: string, literal: boolean }>}
 */
function splitLiterals(text) {
  /** @type {Array<{ text: string, literal: boolean }>} */
  const parts = [];
  /** @type {string | null} The quote that closes the literal being read. */
  let quote = null;
  let escaped = false;
  let current = "";
  for (const character of text) {
    if (quote === null) {
      if (!"\"'`".includes(character)) {
        current += character;
        continue;
      }
      parts.push({ text: current, literal: false });
      current = character;
      quote = character;
      continue;
    }
    current += character;
    if (escaped) {
      escaped = false;
    } else if (character === "\\") {
      escaped = true;
    } else if (character === quote) {
      parts.push({ text: current, literal: true });
      current = "";
      quote = null;
    }
  }
  parts.push({ text: current, literal: quote !== null });
  return parts;
}

/**
 * A declaration's text with its layout removed: outside string and template
 * literals, whitespace is collapsed and dropped around punctuation, so
 * wrapping a signature onto several lines or re-indenting it gives the same
 * string. A literal is kept exactly, because its spaces are part of its value.
 *
 * @param {string[]} lines
 * @returns {string}
 */
function withoutLayout(lines) {
  return splitLiterals(lines.join(" "))
    .map(({ text, literal }) =>
      literal
        ? text
        : text
            .replace(/\s+/g, " ")
            .replace(/\s*([^\w$\s])\s*/g, "$1")
            .trim(),
    )
    .join("");
}

/**
 * Unions whose added members the public API guide says are not breaking: a
 * catalogue without a new message key falls back to English, a new layer
 * definition kind (a layer, a control, a colour, a vector source layer) is a
 * new way to write a definition that the validator accepts, and an open union
 * (a failure kind, the layer status, or a vocabulary a host picks from) is one
 * a host reads with a default branch for a member it does not know. A host
 * that switches over one of these exhaustively is the accepted cost; removing
 * a member is still flagged. A union written inline in a member line is not a
 * named union, so a new member there is still flagged.
 */
export const UNIONS_THAT_MAY_GROW = new Set([
  "MessageKey",
  "LayerDefinition",
  "LayerControlDefinition",
  "ShapeColour",
  "VectorSourceLayer",
  // Failure kinds: why something failed or was refused. `SearchErrorKind` and
  // `CatalogueFailure` are `RequestFailureKind` today, and stay open if a port
  // gives them kinds of their own.
  "RequestFailureKind",
  "SearchErrorKind",
  "CatalogueFailure",
  "LocationErrorKind",
  "LayerErrorKind",
  "RoutingErrorKind",
  "FeatureQueryErrorKind",
  "MapEngineErrorKind",
  "MapEngineErrorReason",
  "MapImageExportErrorKind",
  "ClipboardFailureKind",
  "FileSaveFailureKind",
  "FileOpenErrorKind",
  "MapCairnErrorKind",
  "DrawIssue",
  "ShapeImportRefusal",
  "ShapeImportSkip",
  "InvalidColourReason",
  "DefinitionTextProblemKind",
  "MessageCatalogueProblemKind",
  // The status a page reads for each layer.
  "MapLayerStatus",
  // Vocabularies a host picks from in the element's options or a layer definition.
  "MapTool",
  "TravelMode",
  "MarkerShape",
  "FillPattern",
  "LineDash",
  "VectorTileEncoding",
]);

/**
 * Exported interfaces that a host only consumes, so a required member added to
 * one does not stop a host's code from compiling. The public API guide ("How
 * the API grows within 1.x", rule 6) lists them and says why; removing or
 * changing a member of one is still flagged. An interface a host implements
 * (a port or an adapter) never belongs here. An entry needs a reason beside it
 * and a check that no host-facing code or documented host recipe implements
 * it: the SDK's own classes may, and a host that hand-writes a full object of
 * the type (a test double) would break when a member is added.
 */
export const INTERFACES_THAT_MAY_GROW = new Set([
  // The events the element fires. A host listens for them with
  // `addEventListener`, and the element is the only thing that sends one.
  "MapCairnMapEventMap",
  // The element's type. The SDK's own element class implements it and the
  // browser creates the element, so a host reads and sets its members and
  // casts to it, and writes no class of it.
  "MapCairnMapElement",
]);

/**
 * The sentence for a required member a host that implements the interface must
 * now provide, or the note that the interface is one a host only consumes.
 *
 * @param {string} name
 * @param {string} member
 * @returns {string}
 */
function requiredMemberDetail(name, member) {
  return INTERFACES_THAT_MAY_GROW.has(name)
    ? `${name} gained a required member (${member}); a host only consumes it, so adding one is not breaking.`
    : `${name} gained a required member (${member}), so a host that implements it stops compiling.`;
}

/** The header of a type whose implementers a host may write: an interface or an abstract class. */
const IMPLEMENTED_TYPE =
  /^export\s+(?:declare\s+)?(?:(abstract)\s+class|interface)\s/;
/** The start of a member line, as opposed to the continuation of a long type. */
const MEMBER_START =
  /^(?:(?:readonly|static|abstract|protected|get|set)\s+)*(?:\[|["(<]|[\w$])/;
/** A member that is optional: its name is followed by `?`. */
const OPTIONAL_MEMBER =
  /^(?:(?:readonly|static)\s+)*(?:\[[^\]]*\]|"[^"]*"|[\w$]+)\?\s*[:(<]/;

/**
 * The members, at the top level of an interface or abstract class, that a
 * host implementing it must now provide: a line that is new and not optional,
 * or for an abstract class a new abstract member.
 *
 * @param {string[]} beforeLines
 * @param {string[]} afterLines
 * @returns {string[]}
 */
function requiredMembersAdded(beforeLines, afterLines) {
  const header = IMPLEMENTED_TYPE.exec(afterLines[0] ?? "");
  if (header === null) {
    return [];
  }
  const remaining = [...beforeLines];
  const required = [];
  let depth = 0;
  for (const line of afterLines) {
    const index = remaining.indexOf(line);
    const text = line.trim();
    if (index !== -1) {
      remaining.splice(index, 1);
    } else if (
      depth === 1 &&
      MEMBER_START.test(text) &&
      !OPTIONAL_MEMBER.test(text) &&
      (header[1] === undefined || /\babstract\b/.test(text.split(/[:(<]/)[0]))
    ) {
      required.push(text);
    }
    depth += nestingChange(line);
  }
  return required;
}

/**
 * A member line without its trailing comma: adding an enum member after the
 * last one adds a comma to the line before it, which is not a change to it.
 *
 * @param {string} line
 * @returns {string}
 */
function withoutTrailingComma(line) {
  return line.replace(/,\s*$/, "");
}

/** How many removed union members a detail names before it counts the rest. */
export const UNION_MEMBERS_LISTED = 10;

/**
 * The sentence for a union that lost members: the first
 * `UNION_MEMBERS_LISTED` named, then the count of the rest and the total, and
 * the members it gained, named the same way.
 *
 * @param {string} name
 * @param {string[]} gone The members the union lost.
 * @param {string[]} fresh The members it gained.
 * @returns {string}
 */
function unionLossDetail(name, gone, fresh) {
  const listed = (/** @type {string[]} */ members) =>
    members.slice(0, UNION_MEMBERS_LISTED).join(", ");
  const rest = gone.length - UNION_MEMBERS_LISTED;
  const lost =
    rest > 0
      ? `${name} lost ${gone.length} members: ${listed(gone)} and ${rest} more`
      : `${name} lost ${listed(gone)}`;
  if (fresh.length === 0) {
    return `${lost}.`;
  }
  const more = fresh.length - UNION_MEMBERS_LISTED;
  const gained =
    more > 0
      ? `${fresh.length} members: ${listed(fresh)} and ${more} more`
      : listed(fresh);
  return `${lost}, and gained ${gained}.`;
}

/**
 * Classes the change to the stable part of an export: what a host may rely on.
 *
 * @param {ReportEntry} before
 * @param {ReportEntry} after
 * @returns {ApiChange | null}
 */
function compareStable(before, after) {
  const count = (/** @type {ReportEntry} */ entry, /** @type {string} */ tag) =>
    entry.tags.filter((line) => line.includes(tag)).length;
  const name = after.name;
  // An export that was already @internal is unsupported, so changing it breaks no one.
  const supported = count(before, "@internal") === 0;
  if (count(after, "@internal") > count(before, "@internal")) {
    return {
      kind: "gained-internal",
      name,
      likelyBreaking: true,
      detail: `${name} is now tagged @internal, and a host may use it today.`,
    };
  }
  if (withoutLayout(before.lines) === withoutLayout(after.lines)) {
    return null;
  }
  const beforeLines = before.lines.map(withoutTrailingComma);
  const afterLines = after.lines.map(withoutTrailingComma);
  const removed = missingFrom(beforeLines, afterLines);
  const added = missingFrom(afterLines, beforeLines);
  const oldUnion = unionOf(before);
  const newUnion = unionOf(after);
  if (oldUnion !== null && newUnion !== null) {
    const gone = missingFrom(oldUnion.members, newUnion.members);
    const fresh = missingFrom(newUnion.members, oldUnion.members);
    if (gone.length === 0 && fresh.length > 0) {
      return {
        kind: "union-member-added",
        name,
        likelyBreaking: supported && !UNIONS_THAT_MAY_GROW.has(name),
        detail: UNIONS_THAT_MAY_GROW.has(name)
          ? `${name} gained ${fresh.join(", ")}; adding one is not breaking.`
          : `${name} gained ${fresh.join(", ")}, so a host's exhaustive switch stops compiling.`,
      };
    }
    if (gone.length > 0) {
      return {
        kind: "union-member-removed",
        name,
        likelyBreaking: supported,
        detail: unionLossDetail(name, gone, fresh),
      };
    }
    if (oldUnion.header === newUnion.header) {
      return null;
    }
  }
  if (removed.length === 0 && added.length > 0) {
    if (/^export\s+(?:declare\s+)?(?:const\s+)?enum\s/.test(before.lines[0])) {
      return {
        kind: "enum-member-added",
        name,
        likelyBreaking: supported,
        detail: `${name} gained a member, so a host's exhaustive switch stops compiling.`,
      };
    }
    const required = requiredMembersAdded(beforeLines, afterLines).filter(
      (line) => !before.betaMembers.includes(MEMBER_NAME.exec(line)?.[1] ?? ""),
    );
    if (required.length > 0) {
      return {
        kind: "required-member-added",
        name,
        likelyBreaking: supported && !INTERFACES_THAT_MAY_GROW.has(name),
        detail: requiredMemberDetail(name, required[0]),
      };
    }
    return {
      kind: "changed",
      name,
      likelyBreaking: false,
      detail: `${name} gained ${added.length} line${added.length === 1 ? "" : "s"} and lost none.`,
    };
  }
  if (removed.length > 0) {
    return {
      kind: "changed",
      name,
      likelyBreaking: supported,
      detail: `${name} changed or lost a line: ${removed[0].trim()}`,
    };
  }
  return null;
}

/**
 * Whether a stable export became `@beta`, or one of its stable members did.
 * A host may already use it, so it counts as breaking, as the public API guide
 * says. A member that is new, or already `@beta`, is not a change to the stable API.
 *
 * @param {ReportEntry} before
 * @param {ReportEntry} after
 * @returns {ApiChange | null}
 */
function gainedBeta(before, after) {
  const name = after.name;
  if (before.tags.some((line) => line.includes("@internal"))) {
    return null;
  }
  if (after.beta) {
    return {
      kind: "gained-beta",
      name,
      likelyBreaking: true,
      detail: `${name} is now tagged @beta, and a host may use it today.`,
    };
  }
  const member = after.betaMembers.find(
    (candidate) =>
      before.stableMembers.includes(candidate) &&
      !after.stableMembers.includes(candidate),
  );
  if (member === undefined) {
    return null;
  }
  return {
    kind: "gained-beta",
    name,
    likelyBreaking: true,
    detail: `${name}.${member} is now tagged @beta, and a host may use it today.`,
  };
}

/**
 * Classes the change to one export. A change to a `@beta` export, or to a
 * `@beta` member, is allowed in a minor release, so only the stable part is
 * judged; becoming `@beta` is the exception.
 *
 * @param {ReportEntry} before
 * @param {ReportEntry} after
 * @returns {ApiChange | null}
 */
function compareEntries(before, after) {
  if (!before.beta) {
    const gained = gainedBeta(before, after);
    if (gained !== null) {
      return gained;
    }
  }
  const view = (/** @type {ReportEntry} */ entry) =>
    before.beta ? entry : { ...entry, lines: entry.stable };
  const change = compareStable(view(before), view(after));
  if (before.beta) {
    return change === null ? null : { ...change, likelyBreaking: false };
  }
  if (change?.likelyBreaking) {
    return change;
  }
  return newRequiredBetaMember(before, after) ?? change;
}

/**
 * A required member that is new and `@beta` still stops a host that implements
 * the interface from compiling, so it is a required member added like any other.
 * A `@beta` member that existed before, or an optional one, is not. Neither is
 * one in an interface whose every member was already `@beta`: implementing it
 * was never part of the promise.
 *
 * @param {ReportEntry} before
 * @param {ReportEntry} after
 * @returns {ApiChange | null}
 */
function newRequiredBetaMember(before, after) {
  const known = new Set([...before.stableMembers, ...before.betaMembers]);
  const [member] = requiredMembersAdded(
    before.lines.map(withoutTrailingComma),
    after.lines.map(withoutTrailingComma),
  ).filter((line) => {
    const name = MEMBER_NAME.exec(line)?.[1];
    return (
      name !== undefined && after.betaMembers.includes(name) && !known.has(name)
    );
  });
  if (member === undefined) {
    return null;
  }
  const wasOnlyBeta =
    before.stableMembers.length === 0 && before.betaMembers.length > 0;
  return {
    kind: "required-member-added",
    name: after.name,
    likelyBreaking:
      !wasOnlyBeta &&
      !before.tags.some((line) => line.includes("@internal")) &&
      !INTERFACES_THAT_MAY_GROW.has(after.name),
    detail: requiredMemberDetail(after.name, member),
  };
}

/**
 * Compares two API reports of one entry point.
 *
 * @param {string | null} before The report at the last release, null when the entry point is new.
 * @param {string | null} after The report now, null when the entry point is gone.
 * @returns {ApiChange[]} Sorted by name.
 */
export function diffReports(before, after) {
  const old = before === null ? new Map() : parseReport(before);
  const current = after === null ? new Map() : parseReport(after);
  /** @type {ApiChange[]} */
  const changes = [];
  for (const [name, entry] of current) {
    const previous = old.get(name);
    if (previous === undefined) {
      changes.push({
        kind: "added",
        name,
        likelyBreaking: false,
        detail: `${name} is a new export.`,
      });
      continue;
    }
    const change = compareEntries(previous, entry);
    if (change !== null) {
      changes.push(change);
    }
  }
  for (const name of old.keys()) {
    if (!current.has(name)) {
      changes.push({
        kind: "removed",
        name,
        likelyBreaking:
          !old.get(name).tags.some((line) => line.includes("@internal")) &&
          !old.get(name).beta,
        detail: `${name} is no longer exported.`,
      });
    }
  }
  return changes.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Where reports are read from: a git tag or the working tree.
 *
 * @typedef {object} ReportSource
 * @property {(folder: string) => string[]} list The report file names in a package's `api` folder.
 * @property {(path: string) => string | null} read A report's text, null when it does not exist.
 * @property {() => string[]} [packages] The folder names under `packages/` the source holds, so a package that was released and has since been removed is still read. A source without it holds the SDK packages only.
 */

/**
 * The packages whose reports are read: the SDK packages, then any other
 * package the sources name, in name order. A package removed from the release
 * list is read through the source at the release tag, which still names it.
 *
 * @param {...ReportSource} sources
 * @returns {string[]} Folder names under `packages/`.
 */
export function reportedPackages(...sources) {
  const others = new Set(
    sources.flatMap((source) => source.packages?.() ?? []),
  );
  for (const name of SDK_PACKAGES) {
    others.delete(name);
  }
  return [...SDK_PACKAGES, ...[...others].sort()];
}

/**
 * Compares the API reports of every SDK package between two sources, and of a
 * package either source still holds that is no longer an SDK package.
 *
 * @param {ReportSource} before
 * @param {ReportSource} after
 * @returns {Array<ApiChange & { package: string, entry: string }>}
 */
export function compareApiReports(before, after) {
  return reportedPackages(before, after).flatMap((name) => {
    const folder = `packages/${name}/api`;
    const files = [...new Set([...before.list(folder), ...after.list(folder)])];
    return files.sort().flatMap((file) =>
      diffReports(
        before.read(`${folder}/${file}`),
        after.read(`${folder}/${file}`),
      ).map((change) => ({
        ...change,
        package: `@mapcairn/${name}`,
        entry: file.replace(/\.api\.md$/, ""),
      })),
    );
  });
}
