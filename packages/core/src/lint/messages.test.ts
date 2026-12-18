// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { EN_GB_CATALOGUE } from "../messages/en-GB";
import {
  OPTIONAL_PLACEHOLDERS,
  optionalPlaceholdersOf,
} from "../messages/optionalPlaceholders";
import { parsePluralForms, pluralFormsOf } from "../messages/pluralForms";
import type { MessageKey } from "../ports/messages";

/**
 * The placeholder names each `MessageKey` takes, kept by hand beside
 * `MessageParams` in `ports/messages.ts` (a type, so it carries no runtime
 * information this test can read). A key missing here, or whose set of
 * names does not match this list, fails the test below: that is how an
 * added `MessageKey` without a matching `MessageParams` entry, or a
 * catalogue string whose placeholder has drifted from it, fails the build
 * rather than only a review.
 */
const EXPECTED_PLACEHOLDERS: Record<MessageKey, readonly string[]> = {
  "settings.theme.label": [],
  "settings.theme.system": [],
  "settings.theme.light": [],
  "settings.theme.dark": [],
  "settings.units.label": [],
  "settings.units.metric": [],
  "settings.units.imperial": [],
  "settings.mapShape.label": [],
  "settings.mapShape.flat": [],
  "settings.mapShape.globe": [],
  "settings.zoomButtons.label": [],
  "settings.zoomButtons.description": [],
  "settings.notSaved": [],
  "settings.privacy.heading": [],
  "settings.privacy.link": [],
  "settings.privacy.default": [],
  // Common joins
  "common.followedBy": ["first", "second"],
  "common.commaJoined": ["first", "second"],
  "common.dotJoined": ["first", "second"],
  // Formatting
  "format.hemisphereNorth": [],
  "format.hemisphereSouth": [],
  "format.hemisphereEast": [],
  "format.hemisphereWest": [],
  "format.wordNorth": [],
  "format.wordSouth": [],
  "format.wordEast": [],
  "format.wordWest": [],
  "format.wordDegree": [],
  "format.wordMinute": [],
  "format.wordSecond": [],
  "format.day": ["date"],
  "format.utcTime": ["time"],
  "format.utcRange": ["start", "end"],
  "format.timeOnDay": ["time", "day"],
  "search.coordinatesLabel": ["latitude", "longitude"],
  // Units and durations
  "units.metre": ["count"],
  "units.kilometre": ["count"],
  "units.foot": ["count"],
  "units.mile": ["count"],
  "units.squareMetre": ["count"],
  "units.hectare": ["count"],
  "units.squareKilometre": ["count"],
  "units.squareFoot": ["count"],
  "units.acre": ["count"],
  "units.squareMile": ["count"],
  "units.symbol.metre": [],
  "units.symbol.kilometre": [],
  "units.symbol.foot": [],
  "units.symbol.mile": [],
  "units.symbol.squareMetre": [],
  "units.symbol.hectare": [],
  "units.symbol.squareKilometre": [],
  "units.symbol.squareFoot": [],
  "units.symbol.acre": [],
  "units.symbol.squareMile": [],
  "units.reading": ["number", "symbol"],
  "duration.day": ["count"],
  "duration.hour": ["count"],
  "duration.minute": ["count"],
  "duration.underMinute": [],
  "scale.label": ["distance"],
  // Errors
  "error.search.offline": [],
  "error.search.network": [],
  "error.search.rate-limited": [],
  "error.search.server": [],
  "error.search.invalid": [],
  "error.search.unauthorised": [],
  "error.location.denied": [],
  "error.location.unavailable": [],
  "error.location.timeout": [],
  "error.routing.network": [],
  "error.routing.rate-limited": [],
  "error.routing.noRoute": [],
  "error.routing.noReachableArea": [],
  "error.routing.invalid": [],
  "error.routing.unsupported": [],
  "error.routing.unauthorised": [],
  "error.routing.server": [],
  // Directions
  "directions.participle.drive": [],
  "directions.participle.walk": [],
  "directions.participle.cycle": [],
  // Layer status lines
  "describe.zoomIn": ["level"],
  "describe.zoomOut": ["level"],
  "describe.layersLoading": [],
  "describe.layersLoadFailed": [],
  "describe.noLayers": [],
  "describe.layersRefreshFailed": [],
  "describe.layersSkipped": ["count"],
  "describe.tilesNoImagery": ["when"],
  "describe.tilesUnavailable": [],
  "describe.tilesSlow": [],
  "describe.tilesWrongFormat": [],
  // Announcements
  "announce.layerLoaded": ["name", "count"],
  "announce.layerStatus": ["name", "status"],
  "announce.layerCapped": ["name", "shown"],
  "announce.layerZoomIn": ["name", "level"],
  "announce.layerZoomOut": ["name", "level"],
  "announce.layerOn": ["name"],
  "announce.layersTurnedOff": ["count"],
  "announce.layersTurnedBackOn": ["count"],
  "announce.layerLoadFailed": ["name"],
  "announce.layerInvalid": ["name"],
  "announce.layerOffline": ["name"],
  "announce.layerUnauthorised": ["name"],
  "announce.layerServerFailed": ["name"],
  "announce.layerRateLimited": ["name"],
  "announce.tilesRecovered": ["name"],
  "announce.imageSaved": [],
  "announce.imageFailed": [],
  "announce.noFeaturesHere": [],
  "announce.featuresFound": ["count"],
  "announce.nothingFoundHere": [],
  "announce.layersDidNotAnswer": ["names"],
  "announce.askedOfAvailable": ["asked", "available"],
  "announce.layerUnavailable": ["name"],
  "announce.layersUnavailable": ["count"],
  "announce.linkLayersUnavailable": ["count"],
  "announce.layersSkipped": ["count"],
  "announce.layersAdded": ["count"],
  "announce.layersRemoved": ["count"],
  "announce.layersUpdated": ["changes"],
  "announce.featureSelected": ["title", "total"],
  "announce.featuresSelected": ["count", "total"],
  "announce.featureDeselected": ["title", "total"],
  "announce.featuresDeselected": ["count", "total"],
  "announce.selectionCleared": [],
  "announce.selectionFull": ["limit"],
  "announce.showingFeature": ["title"],
  "announce.detailShown": ["title"],
  "announce.detailError": [],
  "announce.searchResults": ["count"],
  "announce.searchPicked": ["label"],
  "announce.coordinateResult": ["results", "label"],
  "announce.noResults": [],
  "announce.suggestions": ["count"],
  "announce.noSuggestions": [],
  "announce.suggestionsUnavailable": [],
  "announce.locationFound": ["accuracy"],
  "announce.copied": [],
  "announce.copyFailed": [],
  "announce.pinDropped": ["position"],
  "announce.pinCleared": [],
  "announce.basemapChanged": ["name"],
  "announce.projection.flat": [],
  "announce.projection.globe": [],
  "announce.zoom": ["level"],
  "announce.detent.peek": [],
  "announce.detent.half": [],
  "announce.detent.full": [],
  "announce.surfaceOpened": ["name"],
  "announce.surfaceClosed": ["name"],
  "announce.tileError": [],
  "announce.offline": [],
  "announce.addressFound": ["address"],
  "announce.addressNotFound": [],
  "announce.addressError": [],
  "announce.stopAdded": ["letter", "count"],
  "announce.stopLimit": ["max"],
  "announce.stopRemoved": ["letter"],
  "announce.stopMoved": ["position", "total", "letter"],
  "announce.routeFound": ["distance", "duration", "mode"],
  "announce.areaFound": ["count", "mode", "area"],
  "announce.routingCancelled": [],
  "announce.directionsCleared": [],
  "announce.timeMoved": ["time"],
  // Drawing
  "draw.hint.point": [],
  "draw.hint.line": [],
  "draw.hint.polygon": [],
  "draw.hint.circle": [],
  "draw.issue.too-few-vertices": [],
  "draw.issue.self-intersecting": [],
  "draw.issue.degenerate": [],
  "draw.issue.radius-missing": [],
  "draw.issue.radius-too-large": [],
  "draw.measure.circle": ["radius", "area"],
  "draw.measure.line": ["length"],
  "draw.measure.polygonArea": ["area"],
  "draw.measure.polygon": ["area", "perimeter"],
  "draw.measure.radiusAndArea": ["radius", "area"],
  "draw.sentence.circle": ["radius", "area"],
  "draw.sentence.line": ["length"],
  "draw.sentence.polygonArea": ["area"],
  "draw.sentence.polygon": ["area", "perimeter"],
  "draw.vertexAdded": ["count"],
  "draw.vertexAddedTo": ["count", "label"],
  "draw.circleChanged": ["label"],
  "draw.pointMoved": ["label"],
  "draw.vertexMoved": ["index", "label"],
  "draw.vertexInserted": ["label", "index", "count"],
  "draw.vertexRemoved": ["label", "count"],
  "draw.pointAdded": ["label"],
  "draw.finished": ["label"],
  "draw.vertexSelected": ["index", "count", "label"],
  "draw.pathSelected": ["label", "count"],
  "draw.shapeSelected": ["label"],
  "draw.discarded.point": [],
  "draw.discarded.line": [],
  "draw.discarded.polygon": [],
  "draw.discarded.circle": [],
  "draw.deleted": ["label"],
  "draw.clearedOne": [],
  "draw.clearedAll": ["count"],
  "draw.undone": [],
  "draw.redone": [],
  "draw.loaded": ["count"],
  "draw.import.refusal.drawing-full": ["max"],
  "draw.import.refusal.empty": [],
  "draw.import.refusal.too-large": ["megabytes"],
  "draw.import.refusal.too-deep": [],
  "draw.import.refusal.not-recognised": [],
  "draw.import.refusal.wkt-unreadable": [],
  "draw.import.refusal.gpx-unreadable": [],
  "draw.import.refusal.kml-unreadable": [],
  "draw.import.refusal.too-many-shapes": ["max"],
  "draw.import.refusal.too-many-points": ["max"],
  "draw.import.refusalWithDetail": ["refusal", "detail"],
  "draw.import.skip.self-intersecting": ["count"],
  "draw.import.skip.degenerate": ["count"],
  "draw.import.skip.too-few-vertices": ["count"],
  "draw.import.skip.radius-missing": ["count"],
  "draw.import.skip.radius-too-large": ["count"],
  "draw.import.skip.out-of-range": ["count"],
  "draw.import.skip.too-many-points": ["count", "max"],
  "draw.import.skip.malformed": ["count"],
  "draw.import.skip.unsupported": ["count"],
  "draw.import.skip.other-srid": ["count", "srid"],
  "draw.import.skipped": ["total", "reasons"],
  "draw.import.noShapes": [],
  "draw.import.noneImported": [],
  "draw.import.imported": ["count"],
  "draw.import.holesLeftOut": ["count"],
  "draw.import.axisHint.lat-lng": [],
  "draw.import.axisHint.lng-lat": [],
  "common.itemCount": ["count"],
  "settings.language.label": [],
  "settings.language.autoNamed": ["language"],
  "settings.language.changed": ["language"],
  "settings.language.loadFailed": ["language"],
  // Components: chrome, host, ui, panels and the app shell
  "chrome.endStack.label": [],
  "chrome.endStack.resetBearing": [],
  "chrome.endStack.controls": [],
  "chrome.endStack.locate": [],
  "chrome.endStack.zoomControls": [],
  "chrome.endStack.zoomIn": [],
  "chrome.endStack.zoomOut": [],
  "chrome.attribution.label": [],
  "chrome.readout.label": [],
  "chrome.readout.zoomShort": ["level"],
  "chrome.readout.zoomSpoken": ["level"],
  "chrome.readout.zoomSpokenAfterPosition": ["level"],
  "chrome.sheet.resize": [],
  "chrome.sheet.close": [],
  "chrome.sheet.back": [],
  "host.map.label": [],
  "host.map.roleDescription": [],
  "ui.dismiss": [],
  "panels.basemap.groupLabel": [],
  "panels.basemap.unavailable": [],
  "panels.shapes.title": [],
  "panels.shapes.empty": [],
  "panels.shapes.listLabel": [],
  "panels.shapes.unfinished": ["label"],
  "panels.shapes.deleteSelected": [],
  "panels.shapes.deleteAll": [],
  "panels.shapes.importHeading": [],
  "panels.shapes.import": [],
  "panels.shapes.axisOrderLabel": [],
  "panels.shapes.axisOrder.lng-lat": [],
  "panels.shapes.axisOrder.lat-lng": [],
  "panels.shapes.axisReread.lat-lng": [],
  "panels.shapes.axisReread.lng-lat": [],
  "panels.shapes.exportHeading": [],
  "panels.shapes.downloadGeoJson": [],
  "panels.shapes.downloadCsv": [],
  "panels.shapes.downloadWkt": [],
  "panels.shapes.copyLink": [],
  "panels.shapes.storageNote": [],
  "panels.shapes.storageNoteWithoutLink": [],
  "panels.help.title": [],
  "panels.help.searchHeading": [],
  "panels.help.searchDescription": [],
  "panels.help.keyboardHeading": [],
  "panels.help.drawingHeading": [],
  "panels.help.accessibilityHeading": [],
  "panels.help.accessibilityDescription": [],
  "panels.pin.title": [],
  "panels.pin.drop": [],
  "panels.pin.show": [],
  "panels.export.title": [],
  "panels.export.description": [],
  "panels.export.save": [],
  "app.tryAgain": [],
  "app.sheetTitle.directions": [],
  "app.sheetTitle.settings": [],
  "app.banner.engineFailed": [],
  "app.banner.basemapFailed": [],
  "app.banner.basemapUnavailable": ["name"],
  "app.banner.online": [],
  "app.banner.usePreviousBasemap": [],
  "app.webgl.title": [],
  "app.webgl.advice": [],
  // Short durations
  "duration.short.day": ["count"],
  "duration.short.hour": ["count"],
  "duration.short.minute": ["count"],
  "duration.short.underMinute": [],
  // Travel modes and stops
  "directions.mode.drive": [],
  "directions.mode.walk": [],
  "directions.mode.cycle": [],
  "directions.stop": ["letter", "place"],
  // Default shape labels
  "draw.shapeLabel.point": ["serial"],
  "draw.shapeLabel.line": ["serial"],
  "draw.shapeLabel.polygon": ["serial"],
  "draw.shapeLabel.circle": ["serial"],
  // WKT reader faults
  "wkt.atPosition": ["fault", "position"],
  "wkt.unexpectedCharacter": [],
  "wkt.unexpectedText": [],
  "wkt.expectedKeyword": ["kind"],
  "wkt.expectedNumber": [],
  "wkt.invalidNumber": [],
  "wkt.zNeedsThree": [],
  "wkt.expectedSrid": [],
  "wkt.sridDigits": ["max"],
  "wkt.expectedType": [],
  "wkt.unknownType": ["keyword"],
  "wkt.unexpectedWord": [],
  "wkt.nestedTooDeep": [],
  "wkt.mixedBrackets": [],
  "wkt.measureUnsupported": [],
  "wkt.typeUnsupported": ["keyword"],
  "wkt.onlySrid": ["supported", "srid"],
  // Layer formatters and class labels
  "layers.formatter.agoDay": ["count"],
  "layers.formatter.agoHour": ["count"],
  "layers.formatter.agoMinute": ["count"],
  "layers.formatter.inDay": ["count"],
  "layers.formatter.inHour": ["count"],
  "layers.formatter.inMinute": ["count"],
  "layers.formatter.justNow": [],
  "layers.interval.upTo": ["high", "unit"],
  "layers.interval.andAbove": ["low", "unit"],
  "layers.interval.range": ["low", "high", "unit"],
  // Tools: shared
  "tools.done": [],
  "tools.addPointAtCentre": [],
  // Tools: draw
  "tools.draw.region": [],
  "tools.draw.toolbar": [],
  "tools.draw.shapeToDraw": [],
  "tools.draw.mode.point": [],
  "tools.draw.mode.line": [],
  "tools.draw.mode.polygon": [],
  "tools.draw.mode.circle": [],
  "tools.draw.selectedPoints": ["count"],
  "tools.draw.circleGroup": [],
  "tools.draw.previousPoint": [],
  "tools.draw.nextPoint": [],
  "tools.draw.insertPoint": [],
  "tools.draw.pointOf": ["index", "total"],
  "tools.draw.removePoint": [],
  "tools.draw.removePointLabel": [],
  "tools.draw.smallerRadius": [],
  "tools.draw.smallerRadiusLabel": [],
  "tools.draw.largerRadius": [],
  "tools.draw.largerRadiusLabel": [],
  "tools.draw.radiusToCentre": [],
  "tools.draw.radiusToCentreLabel": [],
  "tools.draw.movePoint": [],
  "tools.draw.addPointLabel": [],
  "tools.draw.movePointLabel": [],
  "tools.draw.insertPointLabel": [],
  "tools.draw.selectPointFirst": [],
  "tools.draw.nothingToUndo": [],
  "tools.draw.nothingToRedo": [],
  "tools.draw.selectShapeFirst": [],
  "tools.draw.atFewestPoints": [],
  "tools.draw.cancelShape": [],
  "tools.draw.deleteShape": [],
  "tools.draw.undo": [],
  "tools.draw.redo": [],
  "tools.draw.shapesAndExport": [],
  "tools.draw.finish": [],
  "tools.draw.selectedHint": [],
  "tools.draw.status.empty": [],
  "tools.draw.status.drawing": ["label", "count"],
  "tools.draw.status.shapes": ["count"],
  "tools.draw.file.unreadable": [],
  "tools.draw.file.unsupported": [],
  "tools.draw.linkLimitNote": ["max"],
  "tools.draw.nothingToExport": [],
  "tools.draw.saved": ["count", "filename"],
  "tools.draw.saveFailed": [],
  "tools.draw.tooManyToShare": [],
  "tools.draw.nothingToShare": [],
  "tools.draw.nothingToCopy": ["count"],
  "tools.draw.linkCopied": [],
  "tools.draw.linkCopiedLeftOut": ["count"],
  "tools.draw.linkCopyFailed": [],
  // Tools: pin card
  "tools.pin.heading": [],
  "tools.pin.noAddress": [],
  "tools.pin.lookUp": [],
  "tools.pin.lookingUp": [],
  "tools.pin.lookupNote": [],
  "tools.pin.copy": [],
  "tools.pin.clear": [],
  "tools.pin.copied": [],
  "tools.pin.copyFailed": [],
  // Tools: search
  "tools.search.label": [],
  "tools.search.places": [],
  "tools.search.clear": [],
  "tools.search.suggestions": [],
  "tools.search.results": [],
  "tools.search.searching": [],
  "tools.search.nothingMatched": [],
  // Tools: locate
  "tools.locate.locating": [],
  // Tools: directions
  "tools.directions.note": [],
  "tools.directions.stops": [],
  "tools.directions.stopsHint": [],
  "tools.directions.stopPrefix": ["letter"],
  "tools.directions.moveUp": ["letter"],
  "tools.directions.moveDown": ["letter"],
  "tools.directions.remove": ["letter"],
  "tools.directions.addAtCentre": [],
  "tools.directions.addPin": [],
  "tools.directions.droppedPin": [],
  "tools.directions.route": [],
  "tools.directions.travelMode": [],
  "tools.directions.getRoute": [],
  "tools.directions.cancel": [],
  "tools.directions.needTwo": [],
  "tools.directions.searchHeading": [],
  "tools.directions.searchForm": [],
  "tools.directions.searchInput": [],
  "tools.directions.searchPlaceholder": [],
  "tools.directions.placesFound": [],
  "tools.directions.addPlace": ["place"],
  "tools.directions.areaHeading": [],
  "tools.directions.areaHint": [],
  "tools.directions.showArea": ["time"],
  "tools.directions.findingRoute": [],
  "tools.directions.findingArea": [],
  "tools.directions.clear": [],
  "tools.directions.legs": [],
  "tools.directions.reachesArea": ["area"],
  "tools.directions.routeSummary": ["mode", "how", "count"],
  "tools.directions.leg": ["from", "to", "distance", "duration"],
  // Layers
  "layers.title": [],
  "layers.intro": [],
  "layers.theFeature": [],
  "layers.usesCost": ["cost"],
  "layers.keyFor": ["name"],
  "layers.status.loading": [],
  "layers.status.updated": ["time", "count"],
  "layers.status.updatedCapped": ["time", "count"],
  "layers.status.updatedEmpty": ["time", "text"],
  "layers.status.loadFailedNetwork": [],
  "layers.status.loadFailedOffline": [],
  "layers.status.loadFailedInvalid": [],
  "layers.status.loadFailedUnauthorised": [],
  "layers.status.loadFailedServer": [],
  "layers.status.loadFailedRateLimited": [],
  "layers.identify.hint": [],
  "layers.identify.cap": ["count"],
  "layers.identify.lookingUp": [],
  "layers.list.summary": ["count"],
  "layers.list.sortBy": [],
  "layers.list.showOnMap": [],
  "layers.list.showAll": ["count"],
  "layers.save.group": ["name"],
  "layers.save.geojson": [],
  "layers.save.csv": [],
  "layers.save.note": ["max"],
  "layers.save.done": ["count", "name", "filename"],
  "layers.save.doneCapped": ["count", "total", "name", "filename"],
  "layers.save.failed": [],
  "layers.card.opensInNewTab": [],
  "layers.card.back": [],
  "layers.card.showOnMap": [],
  "layers.card.select": [],
  "layers.card.hideArea": [],
  "layers.card.areaFailed": [],
  "layers.choices.heading": ["count"],
  "layers.choices.hint": [],
  "layers.choices.openDetails": [],
  "layers.turnOff.all": [],
  "layers.turnOff.count": ["count"],
  "layers.turnOff.none": [],
  "layers.turnOff.group": ["count", "group"],
  "layers.turnOff.groupShort": ["count"],
  "layers.turnOff.doneAll": ["count"],
  "layers.turnOff.undo": [],
  "layers.turnOff.undoAll": ["count"],
  "layers.turnOff.doneGroup": ["count", "group"],
  "layers.turnOff.undoGroup": ["count", "group"],
  "layers.order.title": [],
  "layers.order.up": ["name"],
  "layers.order.down": ["name"],
  "layers.order.moved": ["name", "position", "count"],
  "layers.key.title": [],
  "layers.key.toggle": ["count"],
  "layers.key.chip": ["count"],
  "layers.key.scrolling": [],
  "layers.key.showing": ["time"],
  "layers.key.nameKey": ["name"],
  "layers.time.date": [],
  "layers.time.time": [],
  "layers.time.status": ["slot", "newest"],
  // Definition text: layer and basemap fields, keyboard help
  "basemap.bright.name": [],
  "basemap.liberty.name": [],
  "basemap.colorful.name": [],
  "basemap.fiord.name": [],
  "basemap.dark.name": [],
  "basemap.positron.name": [],
  "basemap.osm.name": [],
  "keyHelp.keys.arrowKeys": [],
  "keyHelp.keys.shiftUpDown": [],
  "keyHelp.keys.shiftLeftRight": [],
  "keyHelp.keys.plusMinus": [],
  "keyHelp.keys.homeOr0": [],
  "keyHelp.keys.p": [],
  "keyHelp.keys.i": [],
  "keyHelp.keys.escape": [],
  "keyHelp.keys.space": [],
  "keyHelp.keys.enter": [],
  "keyHelp.keys.squareBrackets": [],
  "keyHelp.keys.deleteBackspace": [],
  "keyHelp.keys.undo": [],
  "keyHelp.keys.paletteCtrl": [],
  "keyHelp.keys.paletteMeta": [],
  "keyHelp.map.pan": [],
  "keyHelp.map.panFurther": [],
  "keyHelp.map.rotate": [],
  "keyHelp.map.zoom": [],
  "keyHelp.map.north": [],
  "keyHelp.map.pin": [],
  "keyHelp.map.identify": [],
  "keyHelp.map.escape": [],
  "keyHelp.map.palette": [],
  "keyHelp.draw.addPoint": [],
  "keyHelp.draw.finish": [],
  "keyHelp.draw.nudge": [],
  "keyHelp.draw.selectPoint": [],
  "keyHelp.draw.remove": [],
  "keyHelp.draw.undo": [],
  "keyHelp.draw.escape": [],
  "palette.title": [],
  "palette.input.label": [],
  "palette.runFailed": [],
  "palette.input.labelCommands": [],
  "palette.group.tools": [],
  "palette.group.places": [],
  "palette.open.layers": [],
  "palette.open.directions": [],
  "palette.open.draw": [],
  "palette.open.settings": [],
  "palette.layer.on": [],
  "palette.layer.off": [],
  "palette.detail.current": [],
  "palette.unavailable.location": [],
  "palette.unavailable.layer": [],
  "palette.search": ["query"],
  "palette.onlySearch": [],
  "palette.alreadyOpen": ["section"],
  "host.map.keyInstruction": ["keys", "description"],
  "host.map.named": ["name", "label"],
  "host.map.announcement": ["label", "text"],
  "app.sheetTitle.layers": [],
  "panels.mapStyle.title": [],
  "layers.details.summary": [],
  "layers.details.label": ["name"],
  "chrome.bar.label": [],
  "chrome.bar.layers": [],
  "chrome.bar.directions": [],
  "chrome.bar.draw": [],
  "chrome.bar.settings": [],
  "chrome.bar.commands": [],
};

/** Every `{name}` placeholder used in `value`, deduplicated. */
function placeholdersIn(value: string): string[] {
  return [...new Set([...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? ""))];
}

function missingPluralCategories(
  language: string,
  value: string,
): readonly string[] {
  const available = pluralFormsOf(value);
  if (!available) {
    return [];
  }
  return new Intl.PluralRules(language)
    .resolvedOptions()
    .pluralCategories.filter((category) => !available.has(category))
    .sort();
}

describe("the plural category check", () => {
  it("reports the Arabic categories missing from a keyed value", () => {
    expect(
      missingPluralCategories("ar", "one{one} few{few} other{other}"),
    ).toEqual(["many", "two", "zero"]);
  });

  it("reports categories that a two-form value cannot express", () => {
    expect(missingPluralCategories("ru", "one|other")).toEqual(["few", "many"]);
  });

  it("accepts all the categories a language needs and a plain value", () => {
    expect(
      missingPluralCategories(
        "ar",
        "zero{zero} one{one} two{two} few{few} many{many} other{other}",
      ),
    ).toEqual([]);
    expect(missingPluralCategories("ar", "plain {count}")).toEqual([]);
    expect(missingPluralCategories("en-GB", "one|other")).toEqual([]);
  });
});

describe("the English message catalogue", () => {
  it("has exactly the keys this test expects", () => {
    expect(Object.keys(EN_GB_CATALOGUE).sort()).toEqual(
      Object.keys(EXPECTED_PLACEHOLDERS).sort(),
    );
  });

  it.each(Object.keys(EXPECTED_PLACEHOLDERS) as MessageKey[])(
    "%s has a non-empty value whose placeholders match MessageParams",
    (key) => {
      const value = EN_GB_CATALOGUE[key];
      expect(value.length).toBeGreaterThan(0);
      const keyed = parsePluralForms(value);
      if (/^\s*(zero|one|two|few|many|other)\{/.test(value)) {
        expect(keyed, key).toBeDefined();
      }
      const forms = keyed ? [...keyed.values()] : value.split("|");
      if (!keyed && value.includes("|")) {
        expect(forms, key).toHaveLength(2);
      }
      expect(missingPluralCategories("en-GB", value), key).toEqual([]);
      const optional = optionalPlaceholdersOf(key);
      const expected = EXPECTED_PLACEHOLDERS[key]
        .filter((name) => !optional.includes(name))
        .sort();
      for (const form of forms) {
        expect(form.trim().length, key).toBeGreaterThan(0);
        expect(placeholdersIn(form).sort()).toEqual(expected);
      }
    },
  );

  it("marks as optional only parameters a message is given", () => {
    const entries = Object.entries(OPTIONAL_PLACEHOLDERS);
    expect(entries.length).toBeGreaterThan(0);
    for (const [key, names] of entries) {
      expect(EXPECTED_PLACEHOLDERS[key as MessageKey]).toEqual(
        expect.arrayContaining([...(names ?? [])]),
      );
    }
  });

  it("gives every key with plural forms a count to choose the form from", () => {
    for (const key of Object.keys(EXPECTED_PLACEHOLDERS) as MessageKey[]) {
      if (
        EN_GB_CATALOGUE[key].includes("|") ||
        parsePluralForms(EN_GB_CATALOGUE[key])
      ) {
        expect(EXPECTED_PLACEHOLDERS[key], key).toContain("count");
      }
    }
  });
});

/**
 * People do not read long interface text, so a message is one short line and
 * detail goes behind a link (`design-ux` skill, "Copy").
 */
const MAX_MESSAGE_WORDS = 20;

/**
 * Values allowed to run longer, each held at its present length so it cannot
 * grow, with the reason it cannot be cut without losing a fact a person needs.
 */
const LONG_MESSAGES: Partial<
  Record<MessageKey, { words: number; reason: string }>
> = {
  "draw.import.refusal.not-recognised": {
    words: 27,
    reason: "names every format the import reads and the one step a KMZ needs",
  },
  "panels.shapes.storageNote": {
    words: 28,
    reason:
      "the privacy statement for drawn shapes: what is kept, and what a shared link exposes",
  },
  "panels.help.searchDescription": {
    words: 49,
    reason:
      "the only place the coordinate formats search reads are explained, and that they stay on the device",
  },
};

/** The words in one form of a value, a placeholder counting as one word. */
function wordCount(form: string): number {
  return form.split(/\s+/).filter((word) => word.length > 0).length;
}

describe("the length of the English messages", () => {
  it(`keeps every form of every value to ${MAX_MESSAGE_WORDS} words, or its listed length`, () => {
    const tooLong = Object.entries(EN_GB_CATALOGUE).flatMap(([key, value]) => {
      const forms = [...(pluralFormsOf(value)?.values() ?? [value])];
      return forms
        .filter(
          (form) =>
            wordCount(form) >
            (LONG_MESSAGES[key as MessageKey]?.words ?? MAX_MESSAGE_WORDS),
        )
        .map((form) => `${key}: ${wordCount(form)} words`);
    });
    expect(tooLong).toEqual([]);
  });

  it("lists as long only values that need the room", () => {
    const notLong = Object.entries(LONG_MESSAGES)
      .filter(
        ([key]) =>
          wordCount(EN_GB_CATALOGUE[key as MessageKey]) <= MAX_MESSAGE_WORDS,
      )
      .map(([key]) => key);
    expect(notLong).toEqual([]);
  });

  it("counts a placeholder as one word and ignores extra spaces", () => {
    expect(wordCount("  Could not load {name}.  Try again. ")).toBe(6);
  });
});
