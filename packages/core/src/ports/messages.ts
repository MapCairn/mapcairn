// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * A key into the shipped message catalogue. One flat, hand-maintained union,
 * grouped by area with a dotted prefix. A component never writes a literal
 * string; it looks up a key through {@link MessageCatalogue.t} or
 * {@link MessageCatalogue.plural} instead, so the text can be replaced or
 * translated without touching the component.
 *
 * @remarks The keys are those of the Settings panel and of the text core's
 *   pure helpers return as a {@link Message} (announcements, descriptions,
 *   units, errors, the draw tool's wording); later steps add a key as each
 *   further component moves off inline copy. `common.itemCount` is the
 *   exception: it carries no user-facing text yet
 *   and exists only so the contract suite can prove {@link
 *   MessageCatalogue.plural} picks the right English form, until a real
 *   plural key is needed.
 */
export type MessageKey =
  | "settings.title"
  | "settings.theme.label"
  | "settings.theme.system"
  | "settings.theme.light"
  | "settings.theme.dark"
  | "settings.units.label"
  | "settings.units.metric"
  | "settings.units.imperial"
  | "settings.mapShape.label"
  | "settings.mapShape.flat"
  | "settings.mapShape.globe"
  | "settings.zoomButtons.label"
  | "settings.zoomButtons.description"
  | "settings.notSaved"
  | "settings.privacy.heading"
  | "settings.privacy.link"
  | "settings.privacy.default"
  // Common joins
  | "common.followedBy"
  | "common.commaJoined"
  | "common.dotJoined"
  // Formatting
  | "format.hemisphereNorth"
  | "format.hemisphereSouth"
  | "format.hemisphereEast"
  | "format.hemisphereWest"
  | "format.wordNorth"
  | "format.wordSouth"
  | "format.wordEast"
  | "format.wordWest"
  | "format.wordDegree"
  | "format.wordMinute"
  | "format.wordSecond"
  | "format.day"
  | "format.utcTime"
  | "format.utcRange"
  | "format.timeOnDay"
  | "search.coordinatesLabel"
  // Units and durations
  | "units.metre"
  | "units.kilometre"
  | "units.foot"
  | "units.mile"
  | "units.squareMetre"
  | "units.hectare"
  | "units.squareKilometre"
  | "units.squareFoot"
  | "units.acre"
  | "units.squareMile"
  | "units.symbol.metre"
  | "units.symbol.kilometre"
  | "units.symbol.foot"
  | "units.symbol.mile"
  | "units.symbol.squareMetre"
  | "units.symbol.hectare"
  | "units.symbol.squareKilometre"
  | "units.symbol.squareFoot"
  | "units.symbol.acre"
  | "units.symbol.squareMile"
  | "units.reading"
  | "duration.day"
  | "duration.hour"
  | "duration.minute"
  | "duration.underMinute"
  | "scale.label"
  // Errors
  | "error.search.offline"
  | "error.search.rate-limited"
  | "error.search.failed"
  | "error.location.denied"
  | "error.location.unavailable"
  | "error.location.timeout"
  | "error.routing.network"
  | "error.routing.rateLimited"
  | "error.routing.noRoute"
  | "error.routing.noReachableArea"
  | "error.routing.invalid"
  | "error.routing.unsupported"
  // Directions
  | "directions.participle.drive"
  | "directions.participle.walk"
  | "directions.participle.cycle"
  // Layer status lines
  | "describe.zoomIn"
  | "describe.zoomOut"
  | "describe.layersLoading"
  | "describe.layersLoadFailed"
  | "describe.noLayers"
  | "describe.layersRefreshFailed"
  | "describe.layersSkipped"
  | "describe.tilesNoImagery"
  | "describe.tilesUnavailable"
  | "describe.tilesSlow"
  | "describe.tilesWrongFormat"
  // Announcements
  | "announce.layerLoaded"
  | "announce.layerStatus"
  | "announce.layerCapped"
  | "announce.layerZoomIn"
  | "announce.layerZoomOut"
  | "announce.layerOn"
  | "announce.layersTurnedOff"
  | "announce.layersTurnedBackOn"
  | "announce.layerLoadFailed"
  | "announce.layerInvalid"
  | "announce.layerOffline"
  | "announce.tilesRecovered"
  | "announce.imageSaved"
  | "announce.imageFailed"
  | "announce.noFeaturesHere"
  | "announce.featuresFound"
  | "announce.nothingFoundHere"
  | "announce.layersDidNotAnswer"
  | "announce.askedOfAvailable"
  | "announce.layerUnavailable"
  | "announce.layersUnavailable"
  | "announce.linkLayersUnavailable"
  | "announce.layersSkipped"
  | "announce.layersAdded"
  | "announce.layersRemoved"
  | "announce.layersUpdated"
  | "announce.featureSelected"
  | "announce.featuresSelected"
  | "announce.featureDeselected"
  | "announce.featuresDeselected"
  | "announce.selectionCleared"
  | "announce.selectionFull"
  | "announce.showingFeature"
  | "announce.detailShown"
  | "announce.detailError"
  | "announce.searchResults"
  | "announce.searchPicked"
  | "announce.coordinateResult"
  | "announce.noResults"
  | "announce.suggestions"
  | "announce.noSuggestions"
  | "announce.suggestionsUnavailable"
  | "announce.locationFound"
  | "announce.copied"
  | "announce.copyFailed"
  | "announce.pinDropped"
  | "announce.pinCleared"
  | "announce.measureDistance"
  | "announce.measureArea"
  | "announce.basemapChanged"
  | "announce.projection.flat"
  | "announce.projection.globe"
  | "announce.zoom"
  | "announce.detent.peek"
  | "announce.detent.half"
  | "announce.detent.full"
  | "announce.surfaceOpened"
  | "announce.surfaceClosed"
  | "announce.tileError"
  | "announce.offline"
  | "announce.addressFound"
  | "announce.addressNotFound"
  | "announce.addressError"
  | "announce.stopAdded"
  | "announce.stopLimit"
  | "announce.stopRemoved"
  | "announce.stopMoved"
  | "announce.routeFound"
  | "announce.areaFound"
  | "announce.routingCancelled"
  | "announce.directionsCleared"
  | "announce.tourSkipped"
  | "announce.timeMoved"
  // Drawing
  | "draw.hint.point"
  | "draw.hint.line"
  | "draw.hint.polygon"
  | "draw.hint.circle"
  | "draw.issue.too-few-vertices"
  | "draw.issue.self-intersecting"
  | "draw.issue.degenerate"
  | "draw.issue.radius-missing"
  | "draw.issue.radius-too-large"
  | "draw.measure.circle"
  | "draw.measure.line"
  | "draw.measure.polygonArea"
  | "draw.measure.polygon"
  | "draw.measure.radiusAndArea"
  | "draw.sentence.circle"
  | "draw.sentence.line"
  | "draw.sentence.polygonArea"
  | "draw.sentence.polygon"
  | "draw.vertexAdded"
  | "draw.vertexAddedTo"
  | "draw.circleChanged"
  | "draw.pointMoved"
  | "draw.vertexMoved"
  | "draw.vertexInserted"
  | "draw.vertexRemoved"
  | "draw.pointAdded"
  | "draw.finished"
  | "draw.vertexSelected"
  | "draw.pathSelected"
  | "draw.shapeSelected"
  | "draw.discarded.point"
  | "draw.discarded.line"
  | "draw.discarded.polygon"
  | "draw.discarded.circle"
  | "draw.deleted"
  | "draw.clearedOne"
  | "draw.clearedAll"
  | "draw.undone"
  | "draw.redone"
  | "draw.loaded"
  | "draw.import.refusal.drawing-full"
  | "draw.import.refusal.empty"
  | "draw.import.refusal.too-large"
  | "draw.import.refusal.too-deep"
  | "draw.import.refusal.not-recognised"
  | "draw.import.refusal.wkt-unreadable"
  | "draw.import.refusal.gpx-unreadable"
  | "draw.import.refusal.kml-unreadable"
  | "draw.import.refusal.too-many-shapes"
  | "draw.import.refusal.too-many-points"
  | "draw.import.refusalWithDetail"
  | "draw.import.skip.self-intersecting"
  | "draw.import.skip.degenerate"
  | "draw.import.skip.too-few-vertices"
  | "draw.import.skip.radius-missing"
  | "draw.import.skip.radius-too-large"
  | "draw.import.skip.out-of-range"
  | "draw.import.skip.too-many-points"
  | "draw.import.skip.malformed"
  | "draw.import.skip.unsupported"
  | "draw.import.skip.other-srid"
  | "draw.import.skipped"
  | "draw.import.noShapes"
  | "draw.import.noneImported"
  | "draw.import.imported"
  | "draw.import.holesLeftOut"
  | "draw.import.axisHint.lat-lng"
  | "draw.import.axisHint.lng-lat"
  | "common.itemCount"
  | "settings.language.label"
  | "settings.language.autoNamed"
  | "settings.language.changed"
  | "settings.language.loadFailed"
  | "settings.language.tryAgain"
  // Components: chrome, host, ui, panels and the app shell
  | "chrome.endStack.label"
  | "chrome.endStack.resetBearing"
  | "chrome.endStack.controls"
  | "chrome.endStack.mapOptions"
  | "chrome.endStack.measure"
  | "chrome.endStack.directions"
  | "chrome.endStack.draw"
  | "chrome.endStack.locate"
  | "chrome.endStack.settings"
  | "chrome.endStack.zoomControls"
  | "chrome.endStack.zoomIn"
  | "chrome.endStack.zoomOut"
  | "chrome.attribution.label"
  | "chrome.readout.label"
  | "chrome.readout.zoomShort"
  | "chrome.readout.zoomSpoken"
  | "chrome.readout.zoomSpokenAfterPosition"
  | "chrome.sheet.resize"
  | "chrome.sheet.close"
  | "chrome.sheet.back"
  | "host.map.label"
  | "host.map.named"
  | "host.map.announcement"
  | "host.map.roleDescription"
  | "ui.skipToMap"
  | "ui.dismiss"
  | "panels.basemap.title"
  | "panels.basemap.groupLabel"
  | "panels.basemap.tryAgain"
  | "panels.basemap.unavailable"
  | "panels.shapes.title"
  | "panels.shapes.empty"
  | "panels.shapes.listLabel"
  | "panels.shapes.unfinished"
  | "panels.shapes.deleteSelected"
  | "panels.shapes.deleteAll"
  | "panels.shapes.importHeading"
  | "panels.shapes.import"
  | "panels.shapes.axisOrderLabel"
  | "panels.shapes.axisOrder.lng-lat"
  | "panels.shapes.axisOrder.lat-lng"
  | "panels.shapes.axisReread.lat-lng"
  | "panels.shapes.axisReread.lng-lat"
  | "panels.shapes.exportHeading"
  | "panels.shapes.downloadGeoJson"
  | "panels.shapes.downloadCsv"
  | "panels.shapes.downloadWkt"
  | "panels.shapes.copyLink"
  | "panels.shapes.storageNote"
  | "panels.shapes.storageNoteWithoutLink"
  | "panels.help.title"
  | "panels.help.tourHeading"
  | "panels.help.tourDescription"
  | "panels.help.tourStart"
  | "panels.help.searchHeading"
  | "panels.help.searchDescription"
  | "panels.help.keyboardHeading"
  | "panels.help.drawingHeading"
  | "panels.help.accessibilityHeading"
  | "panels.help.accessibilityDescription"
  | "panels.pin.title"
  | "panels.pin.drop"
  | "panels.pin.note"
  | "panels.pin.show"
  | "panels.export.title"
  | "panels.export.description"
  | "panels.export.save"
  | "panels.export.error"
  | "app.reload"
  | "app.loadingMap"
  | "app.sheetTitle.directions"
  | "app.sheetTitle.settings"
  | "app.sheetTitle.mapOptions"
  | "app.error.notFound.title"
  | "app.error.notFound.message"
  | "app.error.notFound.link"
  | "app.error.unexpected.title"
  | "app.error.unexpected.message"
  | "app.banner.engineFailed"
  | "app.banner.engineStopped"
  | "app.banner.basemapFailed"
  | "app.banner.basemapUnavailable"
  | "app.banner.retry"
  | "app.banner.tryAgain"
  | "app.banner.online"
  | "app.banner.usePreviousBasemap"
  | "app.webgl.title"
  | "app.webgl.advice"
  | "app.tour.layers.heading"
  | "app.tour.layers.text"
  | "app.tour.mapShape.heading"
  | "app.tour.mapShape.text"
  | "app.tour.search.heading"
  | "app.tour.search.text"
  | "app.tour.welcome.heading"
  | "app.tour.welcome.text"
  | "app.tour.welcome.announcement"
  | "app.tour.ending.heading"
  | "app.tour.ending.text"
  // Short durations
  | "duration.short.day"
  | "duration.short.hour"
  | "duration.short.minute"
  | "duration.short.underMinute"
  // Travel modes and stops
  | "directions.mode.drive"
  | "directions.mode.walk"
  | "directions.mode.cycle"
  | "directions.stop"
  // Default shape labels
  | "draw.shapeLabel.point"
  | "draw.shapeLabel.line"
  | "draw.shapeLabel.polygon"
  | "draw.shapeLabel.circle"
  // WKT reader faults
  | "wkt.atPosition"
  | "wkt.unexpectedCharacter"
  | "wkt.unexpectedText"
  | "wkt.expectedKeyword"
  | "wkt.expectedNumber"
  | "wkt.invalidNumber"
  | "wkt.zNeedsThree"
  | "wkt.expectedSrid"
  | "wkt.sridDigits"
  | "wkt.expectedType"
  | "wkt.unknownType"
  | "wkt.unexpectedWord"
  | "wkt.nestedTooDeep"
  | "wkt.mixedBrackets"
  | "wkt.measureUnsupported"
  | "wkt.typeUnsupported"
  | "wkt.onlySrid"
  // Layer formatters and class labels
  | "layers.formatter.agoDay"
  | "layers.formatter.agoHour"
  | "layers.formatter.agoMinute"
  | "layers.formatter.inDay"
  | "layers.formatter.inHour"
  | "layers.formatter.inMinute"
  | "layers.formatter.justNow"
  | "layers.interval.upTo"
  | "layers.interval.andAbove"
  | "layers.interval.range"
  // Tools: shared
  | "tools.done"
  | "tools.addPointAtCentre"
  | "tools.tryAgain"
  // Tools: measure
  | "tools.measure.region"
  | "tools.measure.label"
  | "tools.measure.distance"
  | "tools.measure.area"
  | "tools.measure.total"
  | "tools.measure.undo"
  | "tools.measure.clear"
  | "tools.measure.hint"
  // Tools: draw
  | "tools.draw.region"
  | "tools.draw.toolbar"
  | "tools.draw.shapeToDraw"
  | "tools.draw.mode.point"
  | "tools.draw.mode.line"
  | "tools.draw.mode.polygon"
  | "tools.draw.mode.circle"
  | "tools.draw.selectedPoints"
  | "tools.draw.selectedPoint"
  | "tools.draw.previousPoint"
  | "tools.draw.nextPoint"
  | "tools.draw.insertPoint"
  | "tools.draw.pointOf"
  | "tools.draw.removePoint"
  | "tools.draw.removePointLabel"
  | "tools.draw.smallerRadius"
  | "tools.draw.smallerRadiusLabel"
  | "tools.draw.largerRadius"
  | "tools.draw.largerRadiusLabel"
  | "tools.draw.radiusToCentre"
  | "tools.draw.radiusToCentreLabel"
  | "tools.draw.movePoint"
  | "tools.draw.addPointLabel"
  | "tools.draw.movePointLabel"
  | "tools.draw.shapesLabel"
  | "tools.draw.insertPointLabel"
  | "tools.draw.selectPointFirst"
  | "tools.draw.atFewestPoints"
  | "tools.draw.cancelShape"
  | "tools.draw.deleteShape"
  | "tools.draw.undo"
  | "tools.draw.redo"
  | "tools.draw.shapesAndExport"
  | "tools.draw.finish"
  | "tools.draw.selectedHint"
  | "tools.draw.status.empty"
  | "tools.draw.status.drawing"
  | "tools.draw.status.shapes"
  | "tools.draw.file.unreadable"
  | "tools.draw.file.unsupported"
  | "tools.draw.linkLimitNote"
  | "tools.draw.nothingToExport"
  | "tools.draw.saved"
  | "tools.draw.saveFailed"
  | "tools.draw.tooManyToShare"
  | "tools.draw.nothingToShare"
  | "tools.draw.nothingToCopy"
  | "tools.draw.linkCopied"
  | "tools.draw.linkCopiedLeftOut"
  | "tools.draw.linkCopyFailed"
  // Tools: pin card
  | "tools.pin.heading"
  | "tools.pin.close"
  | "tools.pin.noAddress"
  | "tools.pin.lookUp"
  | "tools.pin.lookingUp"
  | "tools.pin.lookupFailed"
  | "tools.pin.lookupNote"
  | "tools.pin.copy"
  | "tools.pin.clear"
  | "tools.pin.copied"
  | "tools.pin.copyFailed"
  // Tools: search
  | "tools.search.label"
  | "tools.search.places"
  | "tools.search.clear"
  | "tools.search.suggestions"
  | "tools.search.results"
  | "tools.search.searching"
  | "tools.search.nothingMatched"
  | "tools.search.unavailable"
  | "tools.search.retry"
  // Tools: locate
  | "tools.locate.locating"
  // Tools: tour
  | "tools.tour.progress"
  | "tools.tour.take"
  | "tools.tour.skip"
  | "tools.tour.next"
  | "tools.tour.finish"
  | "tools.tour.skipTour"
  | "tools.tour.close"
  | "tools.tour.stepAnnouncement"
  | "tools.tour.finished"
  // Tools: directions
  | "tools.directions.note"
  | "tools.directions.stops"
  | "tools.directions.stopsHint"
  | "tools.directions.stopPrefix"
  | "tools.directions.moveUp"
  | "tools.directions.moveDown"
  | "tools.directions.remove"
  | "tools.directions.addAtCentre"
  | "tools.directions.addPin"
  | "tools.directions.droppedPin"
  | "tools.directions.full"
  | "tools.directions.route"
  | "tools.directions.travelMode"
  | "tools.directions.getRoute"
  | "tools.directions.cancel"
  | "tools.directions.needTwo"
  | "tools.directions.searchHeading"
  | "tools.directions.searchForm"
  | "tools.directions.searchInput"
  | "tools.directions.searchPlaceholder"
  | "tools.directions.placesFound"
  | "tools.directions.addPlace"
  | "tools.directions.areaHeading"
  | "tools.directions.areaHint"
  | "tools.directions.showArea"
  | "tools.directions.findingRoute"
  | "tools.directions.findingArea"
  | "tools.directions.clear"
  | "tools.directions.legs"
  | "tools.directions.reachesArea"
  | "tools.directions.routeSummary"
  | "tools.directions.leg"
  // Layers
  | "layers.title"
  | "layers.intro"
  | "layers.theFeature"
  | "layers.tryAgain"
  | "layers.usesCost"
  | "layers.keyFor"
  | "layers.status.loading"
  | "layers.status.updated"
  | "layers.status.updatedCapped"
  | "layers.status.updatedEmpty"
  | "layers.status.loadFailedNetwork"
  | "layers.status.loadFailedOffline"
  | "layers.status.loadFailedInvalid"
  | "layers.identify.hint"
  | "layers.identify.cap"
  | "layers.identify.lookingUp"
  | "layers.list.summary"
  | "layers.list.sortBy"
  | "layers.list.showOnMap"
  | "layers.list.showAll"
  | "layers.save.group"
  | "layers.save.geojson"
  | "layers.save.csv"
  | "layers.save.note"
  | "layers.save.done"
  | "layers.save.doneCapped"
  | "layers.save.failed"
  | "layers.card.close"
  | "layers.card.opensInNewTab"
  | "layers.card.back"
  | "layers.card.showOnMap"
  | "layers.card.hideArea"
  | "layers.card.areaFailed"
  | "layers.choices.heading"
  | "layers.choices.close"
  | "layers.choices.hint"
  | "layers.choices.openDetails"
  | "layers.turnOff.all"
  | "layers.turnOff.count"
  | "layers.turnOff.group"
  | "layers.turnOff.doneAll"
  | "layers.turnOff.undo"
  | "layers.turnOff.undoAll"
  | "layers.turnOff.doneGroup"
  | "layers.turnOff.undoGroup"
  | "layers.key.title"
  | "layers.key.toggle"
  | "layers.key.chip"
  | "layers.key.scrolling"
  | "layers.key.showing"
  | "layers.key.nameKey"
  | "layers.time.date"
  | "layers.time.time"
  | "layers.time.status"
  // Definition text: layer and basemap fields, keyboard help
  | "layer.cyclones.name"
  | "layer.cyclones.description"
  | "layer.cyclones.emptyText"
  | "layer.group.floodsStormsAndDroughts"
  | "layer.drought-alerts.name"
  | "layer.drought-alerts.description"
  | "layer.drought-alerts.emptyText"
  | "layer.group.imagery"
  | "layer.control.opacity"
  | "layer.earthquakes.name"
  | "layer.earthquakes.description"
  | "layer.earthquakes.emptyText"
  | "layer.group.earthquakesAndVolcanoes"
  | "layer.earthquakes.control.window.label"
  | "layer.earthquakes.control.window.option.hour"
  | "layer.earthquakes.control.window.option.day"
  | "layer.earthquakes.control.window.option.week"
  | "layer.earthquakes.control.small.label"
  | "layer.earthquakes.control.small.description"
  | "layer.earthquakes.key.1"
  | "layer.earthquakes.key.2"
  | "layer.earthquakes.key.3"
  | "layer.earthquakes.key.4"
  | "layer.earthquakes.key.5"
  | "layer.earthquakes.card.link"
  | "layer.earthquakes.sort.newest"
  | "layer.earthquakes.sort.strongest"
  | "layer.fire-alerts.name"
  | "layer.fire-alerts.description"
  | "layer.fire-alerts.emptyText"
  | "layer.group.fires"
  | "layer.fire-hotspots-viirs.name"
  | "layer.fire-hotspots-viirs.description"
  | "layer.control.date"
  | "layer.fire-hotspots.name"
  | "layer.fire-hotspots.description"
  | "layer.flood-alerts.name"
  | "layer.flood-alerts.description"
  | "layer.flood-alerts.emptyText"
  | "layer.imagery.name"
  | "layer.imagery.description"
  | "layer.population.name"
  | "layer.population.description"
  | "layer.group.people"
  | "layer.rainfall-half-hourly.name"
  | "layer.rainfall-half-hourly.description"
  | "layer.rainfall-half-hourly.disclaimer"
  | "layer.rainfall-half-hourly.control.time.label"
  | "layer.rainfall-half-hourly.control.time.description"
  | "layer.rainfall.name"
  | "layer.rainfall.description"
  | "layer.rainfall.disclaimer"
  | "layer.rainfall.control.date.description"
  | "layer.sea-temperature-anomaly.name"
  | "layer.sea-temperature-anomaly.description"
  | "layer.group.oceans"
  | "layer.volcano-alerts.name"
  | "layer.volcano-alerts.description"
  | "layer.volcano-alerts.emptyText"
  | "layer.world-countries.name"
  | "layer.world-countries.description"
  | "layer.world-countries.disclaimer"
  | "layer.world-countries.emptyText"
  | "layer.group.boundaries"
  | "layer.world-countries.key.1"
  | "layer.world-countries.key.2"
  | "layer.world-countries.key.3"
  | "layer.world-countries.key.4"
  | "layer.world-countries.key.5"
  | "layer.world-countries.sort.name"
  | "layer.world-countries.sort.population"
  | "layer.gdacs.disclaimer"
  | "layer.gdacs.key.1"
  | "layer.gdacs.key.2"
  | "layer.gdacs.key.3"
  | "layer.gdacs.key.4"
  | "layer.gdacs.card.link"
  | "layer.gdacs.sort.newest"
  | "layer.gdacs.sort.alert"
  | "layer.gdacs.detail.label"
  | "layer.gdacs.detail.dataCost"
  | "basemap.bright.name"
  | "basemap.liberty.name"
  | "basemap.colorful.name"
  | "basemap.fiord.name"
  | "basemap.dark.name"
  | "basemap.positron.name"
  | "basemap.osm.name"
  | "keyHelp.keys.arrowKeys"
  | "keyHelp.keys.shiftUpDown"
  | "keyHelp.keys.shiftLeftRight"
  | "keyHelp.keys.plusMinus"
  | "keyHelp.keys.homeOr0"
  | "keyHelp.keys.p"
  | "keyHelp.keys.i"
  | "keyHelp.keys.escape"
  | "keyHelp.keys.space"
  | "keyHelp.keys.enter"
  | "keyHelp.keys.squareBrackets"
  | "keyHelp.keys.deleteBackspace"
  | "keyHelp.keys.undo"
  | "keyHelp.keys.paletteCtrl"
  | "keyHelp.keys.paletteMeta"
  | "keyHelp.map.pan"
  | "keyHelp.map.panFurther"
  | "keyHelp.map.rotate"
  | "keyHelp.map.zoom"
  | "keyHelp.map.north"
  | "keyHelp.map.pin"
  | "keyHelp.map.identify"
  | "keyHelp.map.escape"
  | "keyHelp.map.palette"
  | "keyHelp.draw.addPoint"
  | "keyHelp.draw.finish"
  | "keyHelp.draw.nudge"
  | "keyHelp.draw.selectPoint"
  | "keyHelp.draw.remove"
  | "keyHelp.draw.undo"
  | "keyHelp.draw.escape"
  | "palette.title"
  | "palette.input.label"
  | "palette.input.labelCommands"
  | "palette.runFailed"
  | "palette.site.about"
  | "palette.site.source"
  | "palette.site.sourceDetail"
  | "palette.group.tools"
  | "palette.group.places"
  | "palette.open.layers"
  | "palette.open.directions"
  | "palette.open.draw"
  | "palette.open.settings"
  | "palette.layer.on"
  | "palette.layer.off"
  | "palette.detail.current"
  | "palette.unavailable.location"
  | "palette.unavailable.layer"
  | "palette.search"
  | "palette.footer"
  | "palette.locate"
  | "palette.alreadyOpen"
  | "host.map.keyInstruction"
  | "host.notes.privacy"
  | "host.notes.pinLookup"
  | "host.notes.routing"
  | "host.credits.fixTheMap"
  | "host.credits.about"
  | "host.title.map"
  | "privacy.title"
  | "privacy.updated"
  | "privacy.intro"
  | "privacy.cookies.heading"
  | "privacy.cookies.body"
  | "privacy.storage.heading"
  | "privacy.storage.body"
  | "privacy.analytics.heading"
  | "privacy.analytics.body"
  | "privacy.errors.heading"
  | "privacy.errors.body"
  | "privacy.hosting.heading"
  | "privacy.hosting.body"
  | "privacy.hosting.link"
  | "privacy.tiles.heading"
  | "privacy.tiles.body"
  | "privacy.layers.heading"
  | "privacy.layers.body"
  | "privacy.pins.heading"
  | "privacy.pins.body"
  | "privacy.routes.heading"
  | "privacy.routes.body"
  | "privacy.location.heading"
  | "privacy.location.body"
  | "privacy.contact.heading"
  | "privacy.contact.body"
  | "privacy.contact.issuesLink"
  | "privacy.backToProduct"
  | "privacy.back"
  | "host.about.heading"
  | "host.about.text"
  | "host.about.link"
  | "host.about.product"
  | "host.map.summary"
  | "app.sheetTitle.layers"
  | "panels.mapStyle.title"
  | "layers.details.summary"
  | "layers.details.label"
  | "chrome.bar.label"
  | "chrome.bar.layers"
  | "chrome.bar.directions"
  | "chrome.bar.draw"
  | "chrome.bar.settings"
  | "chrome.bar.commands"
  | "host.map.noScript";

/**
 * A host's own translatable definition text: a host-defined catalogue `key`
 * and the `text` shown in the source language, which is also the fallback
 * when the active catalogue has no translation for the key. The key is never
 * a {@link MessageKey}; it is looked up in {@link MessageCatalogue.definitionTexts}.
 */
export interface HostText {
  /** The key the text is looked up by. */
  readonly key: string;
  /** The text itself, as the host wrote it. */
  readonly text: string;
}

/**
 * Text a definition shows a person: a {@link MessageKey}, looked up in the
 * active catalogue where the definition is rendered; a {@link HostText}, a
 * host's own key with its source text, translated from
 * {@link MessageCatalogue.definitionTexts}; or a plain string, shown as
 * written. A third-party definition keeps writing plain strings. Read it
 * with `resolveText`. A plain string is never taken for a key, so a host opts
 * text in by writing a `HostText`, and the runtime check against the English
 * catalogue decides which strings are shipped keys.
 */
export type DefinitionText = MessageKey | string | HostText;

/**
 * The parameters a key's placeholders need. A key with no placeholders maps
 * to an empty object, so it still takes a `params` argument (for a
 * consistent call shape), but an empty one.
 */
interface MessageParamOverrides {
  // Common joins
  readonly "common.followedBy": {
    readonly first: string;
    readonly second: string;
  };
  readonly "common.commaJoined": {
    readonly first: string;
    readonly second: string;
  };
  readonly "common.dotJoined": {
    readonly first: string;
    readonly second: string;
  };
  // A landmark's name joined to the label of its map
  readonly "host.map.named": {
    readonly name: string;
    readonly label: string;
  };
  // An announcement with the label of the map it came from
  readonly "host.map.announcement": {
    readonly label: string;
    readonly text: string;
  };
  // Formatting
  readonly "format.day": { readonly date: Date };
  readonly "format.utcTime": { readonly time: string };
  readonly "format.utcRange": { readonly start: string; readonly end: string };
  readonly "format.timeOnDay": { readonly time: string; readonly day: string };
  readonly "search.coordinatesLabel": {
    readonly latitude: string;
    readonly longitude: string;
  };
  // Units and durations
  readonly "units.metre": { readonly count: number };
  readonly "units.kilometre": { readonly count: number };
  readonly "units.foot": { readonly count: number };
  readonly "units.mile": { readonly count: number };
  readonly "units.squareMetre": { readonly count: number };
  readonly "units.hectare": { readonly count: number };
  readonly "units.squareKilometre": { readonly count: number };
  readonly "units.squareFoot": { readonly count: number };
  readonly "units.acre": { readonly count: number };
  readonly "units.squareMile": { readonly count: number };
  readonly "duration.day": { readonly count: number };
  readonly "duration.hour": { readonly count: number };
  readonly "duration.minute": { readonly count: number };
  readonly "units.reading": {
    readonly number: number;
    readonly symbol: string;
  };
  readonly "scale.label": { readonly distance: string };
  // Errors
  // Directions
  // Layer status lines
  readonly "describe.zoomIn": { readonly level: number };
  readonly "describe.zoomOut": { readonly level: number };
  readonly "describe.layersSkipped": { readonly count: number };
  readonly "describe.tilesNoImagery": { readonly when: string };
  // Announcements
  readonly "announce.layerLoaded": {
    readonly name: string;
    readonly count: number;
  };
  readonly "announce.layerStatus": {
    readonly name: string;
    readonly status: string;
  };
  readonly "announce.layerCapped": {
    readonly name: string;
    readonly shown: number;
  };
  readonly "announce.layerZoomIn": {
    readonly name: string;
    readonly level: number;
  };
  readonly "announce.layerZoomOut": {
    readonly name: string;
    readonly level: number;
  };
  readonly "announce.layerOn": { readonly name: string };
  readonly "announce.layersTurnedOff": { readonly count: number };
  readonly "announce.layersTurnedBackOn": { readonly count: number };
  readonly "announce.layerLoadFailed": { readonly name: string };
  readonly "announce.layerInvalid": { readonly name: string };
  readonly "announce.layerOffline": { readonly name: string };
  readonly "announce.tilesRecovered": { readonly name: string };
  readonly "announce.featuresFound": { readonly count: number };
  readonly "announce.layersDidNotAnswer": { readonly names: readonly string[] };
  readonly "announce.askedOfAvailable": {
    readonly asked: number;
    readonly available: number;
  };
  readonly "announce.layerUnavailable": { readonly name: string };
  readonly "announce.layersUnavailable": { readonly count: number };
  readonly "announce.linkLayersUnavailable": { readonly count: number };
  readonly "announce.layersSkipped": { readonly count: number };
  readonly "announce.layersAdded": { readonly count: number };
  readonly "announce.layersRemoved": { readonly count: number };
  readonly "announce.layersUpdated": { readonly changes: string };
  readonly "announce.featureSelected": {
    readonly title: string;
    readonly total: number;
  };
  readonly "announce.featuresSelected": {
    readonly count: number;
    readonly total: number;
  };
  readonly "announce.featureDeselected": {
    readonly title: string;
    readonly total: number;
  };
  readonly "announce.featuresDeselected": {
    readonly count: number;
    readonly total: number;
  };
  readonly "announce.selectionFull": { readonly limit: number };
  readonly "announce.showingFeature": { readonly title: string };
  readonly "announce.detailShown": { readonly title: string };
  readonly "announce.searchResults": { readonly count: number };
  readonly "announce.searchPicked": { readonly label: string };
  readonly "announce.coordinateResult": {
    readonly results: string;
    readonly label: string;
  };
  readonly "announce.suggestions": { readonly count: number };
  readonly "announce.locationFound": { readonly accuracy: string };
  readonly "announce.pinDropped": { readonly position: string };
  readonly "announce.measureDistance": { readonly distance: string };
  readonly "announce.measureArea": { readonly area: string };
  readonly "announce.basemapChanged": { readonly name: string };
  readonly "announce.zoom": { readonly level: number };
  readonly "announce.surfaceOpened": { readonly name: string };
  readonly "announce.surfaceClosed": { readonly name: string };
  readonly "announce.addressFound": { readonly address: string };
  readonly "announce.stopAdded": {
    readonly letter: string;
    readonly count: number;
  };
  readonly "announce.stopLimit": { readonly max: number };
  readonly "announce.stopRemoved": { readonly letter: string };
  readonly "announce.stopMoved": {
    readonly position: number;
    readonly total: number;
    readonly letter: string;
  };
  readonly "announce.routeFound": {
    readonly distance: string;
    readonly duration: string;
    readonly mode: string;
  };
  readonly "announce.areaFound": {
    readonly count: number;
    readonly mode: string;
    readonly area: string;
  };
  readonly "announce.timeMoved": { readonly time: string };
  // Drawing
  readonly "draw.measure.circle": {
    readonly radius: string;
    readonly area: string;
  };
  readonly "draw.measure.line": { readonly length: string };
  readonly "draw.measure.polygonArea": { readonly area: string };
  readonly "draw.measure.polygon": {
    readonly area: string;
    readonly perimeter: string;
  };
  readonly "draw.measure.radiusAndArea": {
    readonly radius: string;
    readonly area: string;
  };
  readonly "draw.sentence.circle": {
    readonly radius: string;
    readonly area: string;
  };
  readonly "draw.sentence.line": { readonly length: string };
  readonly "draw.sentence.polygonArea": { readonly area: string };
  readonly "draw.sentence.polygon": {
    readonly area: string;
    readonly perimeter: string;
  };
  readonly "draw.vertexAdded": { readonly count: number };
  readonly "draw.vertexAddedTo": {
    readonly count: number;
    readonly label: string;
  };
  readonly "draw.circleChanged": { readonly label: string };
  readonly "draw.pointMoved": { readonly label: string };
  readonly "draw.vertexMoved": {
    readonly index: number;
    readonly label: string;
  };
  readonly "draw.vertexInserted": {
    readonly label: string;
    readonly index: number;
    readonly count: number;
  };
  readonly "draw.vertexRemoved": {
    readonly label: string;
    readonly count: number;
  };
  readonly "draw.pointAdded": { readonly label: string };
  readonly "draw.finished": { readonly label: string };
  readonly "draw.vertexSelected": {
    readonly index: number;
    readonly count: number;
    readonly label: string;
  };
  readonly "draw.pathSelected": {
    readonly label: string;
    readonly count: number;
  };
  readonly "draw.shapeSelected": { readonly label: string };
  readonly "draw.deleted": { readonly label: string };
  readonly "draw.clearedAll": { readonly count: number };
  readonly "draw.loaded": { readonly count: number };
  readonly "draw.import.refusal.drawing-full": { readonly max: number };
  readonly "draw.import.refusal.too-large": { readonly megabytes: number };
  readonly "draw.import.refusal.too-many-shapes": { readonly max: number };
  readonly "draw.import.refusal.too-many-points": { readonly max: number };
  readonly "draw.import.refusalWithDetail": {
    readonly refusal: string;
    readonly detail: string;
  };
  readonly "draw.import.skip.self-intersecting": { readonly count: number };
  readonly "draw.import.skip.degenerate": { readonly count: number };
  readonly "draw.import.skip.too-few-vertices": { readonly count: number };
  readonly "draw.import.skip.radius-missing": { readonly count: number };
  readonly "draw.import.skip.radius-too-large": { readonly count: number };
  readonly "draw.import.skip.out-of-range": { readonly count: number };
  readonly "draw.import.skip.too-many-points": {
    readonly count: number;
    readonly max: number;
  };
  readonly "draw.import.skip.malformed": { readonly count: number };
  readonly "draw.import.skip.unsupported": { readonly count: number };
  readonly "draw.import.skip.other-srid": {
    readonly count: number;
    readonly srid: string;
  };
  readonly "draw.import.skipped": {
    readonly total: number;
    readonly reasons: string;
  };
  readonly "draw.import.imported": { readonly count: number };
  readonly "draw.import.holesLeftOut": { readonly count: number };
  /** `{count}`, consumed by {@link MessageCatalogue.plural}. */
  readonly "common.itemCount": { readonly count: number };
  readonly "settings.language.autoNamed": { readonly language: string };
  readonly "settings.language.changed": { readonly language: string };
  readonly "settings.language.loadFailed": { readonly language: string };
  // Components: chrome, host, ui, panels and the app shell
  readonly "chrome.readout.zoomShort": { readonly level: string };
  readonly "chrome.readout.zoomSpoken": { readonly level: string };
  readonly "chrome.readout.zoomSpokenAfterPosition": { readonly level: string };
  readonly "panels.shapes.unfinished": { readonly label: string };
  readonly "app.banner.basemapUnavailable": { readonly name: string };
  // Short durations
  readonly "duration.short.day": { readonly count: number };
  readonly "duration.short.hour": { readonly count: number };
  readonly "duration.short.minute": { readonly count: number };
  // Travel modes and stops
  readonly "directions.stop": {
    readonly letter: string;
    readonly place: string;
  };
  // Default shape labels
  readonly "draw.shapeLabel.point": { readonly serial: number };
  readonly "draw.shapeLabel.line": { readonly serial: number };
  readonly "draw.shapeLabel.polygon": { readonly serial: number };
  readonly "draw.shapeLabel.circle": { readonly serial: number };
  // WKT reader faults
  readonly "wkt.atPosition": {
    readonly fault: string;
    readonly position: string;
  };
  readonly "wkt.expectedKeyword": { readonly kind: string };
  readonly "wkt.sridDigits": { readonly max: string };
  readonly "wkt.unknownType": { readonly keyword: string };
  readonly "wkt.typeUnsupported": { readonly keyword: string };
  readonly "wkt.onlySrid": {
    readonly supported: string;
    readonly srid: string;
  };
  // Layer formatters and class labels
  readonly "layers.formatter.agoDay": { readonly count: number };
  readonly "layers.formatter.agoHour": { readonly count: number };
  readonly "layers.formatter.agoMinute": { readonly count: number };
  readonly "layers.formatter.inDay": { readonly count: number };
  readonly "layers.formatter.inHour": { readonly count: number };
  readonly "layers.formatter.inMinute": { readonly count: number };
  readonly "layers.interval.upTo": {
    readonly high: string;
    readonly unit: string;
  };
  readonly "layers.interval.andAbove": {
    readonly low: string;
    readonly unit: string;
  };
  readonly "layers.interval.range": {
    readonly low: string;
    readonly high: string;
    readonly unit: string;
  };
  // Tools: draw
  readonly "tools.draw.selectedPoints": {
    readonly label: string;
    readonly count: number;
  };
  readonly "tools.draw.selectedPoint": {
    readonly label: string;
    readonly index: number;
    readonly total: number;
  };
  readonly "tools.draw.pointOf": {
    readonly index: number;
    readonly total: number;
  };
  readonly "tools.draw.status.drawing": {
    readonly label: string;
    readonly count: number;
  };
  readonly "tools.draw.status.shapes": { readonly count: number };
  readonly "tools.draw.linkLimitNote": { readonly max: number };
  readonly "tools.draw.saved": {
    readonly count: number;
    readonly filename: string;
  };
  readonly "tools.draw.nothingToCopy": { readonly count: number };
  readonly "tools.draw.linkCopiedLeftOut": { readonly count: number };
  // Tools: tour
  readonly "tools.tour.progress": {
    readonly step: number;
    readonly total: number;
  };
  readonly "tools.tour.stepAnnouncement": {
    /** The `tools.tour.progress` message, so the announcement and the card say the step the same way. */
    readonly progress: string;
    readonly heading: string;
    readonly text: string;
  };
  // Tools: directions
  readonly "tools.directions.stopPrefix": { readonly letter: string };
  readonly "tools.directions.moveUp": { readonly letter: string };
  readonly "tools.directions.moveDown": { readonly letter: string };
  readonly "tools.directions.remove": { readonly letter: string };
  readonly "tools.directions.full": { readonly max: number };
  readonly "tools.directions.addPlace": { readonly place: string };
  readonly "tools.directions.showArea": { readonly count: number };
  readonly "tools.directions.reachesArea": { readonly area: string };
  readonly "tools.directions.routeSummary": {
    readonly mode: string;
    /** Unused by the English text, and there for a translation that words it. */
    readonly how: string;
    readonly count: number;
  };
  readonly "tools.directions.leg": {
    readonly from: string;
    readonly to: string;
    readonly distance: string;
    readonly duration: string;
  };
  // Layers
  readonly "layers.usesCost": { readonly cost: string };
  readonly "layers.keyFor": { readonly name: string };
  readonly "layers.details.label": { readonly name: string };
  readonly "palette.search": { readonly query: string };
  readonly "palette.footer": { readonly keys: string };
  readonly "palette.alreadyOpen": { readonly section: string };
  readonly "layers.status.updated": {
    readonly time: string;
    readonly count: number;
  };
  readonly "layers.status.updatedCapped": {
    readonly time: string;
    readonly count: number;
  };
  readonly "layers.status.updatedEmpty": {
    readonly time: string;
    readonly text: string;
  };
  readonly "layers.identify.cap": { readonly count: number };
  readonly "layers.list.summary": { readonly count: number };
  readonly "layers.list.showAll": { readonly count: number };
  readonly "layers.save.group": { readonly name: string };
  readonly "layers.save.note": { readonly max: number };
  readonly "layers.save.done": {
    readonly count: number;
    readonly name: string;
    readonly filename: string;
  };
  readonly "layers.save.doneCapped": {
    readonly count: number;
    readonly total: number;
    readonly name: string;
    readonly filename: string;
  };
  readonly "layers.choices.heading": { readonly count: number };
  readonly "layers.turnOff.count": { readonly count: number };
  readonly "layers.turnOff.group": {
    readonly count: number;
    readonly group: string;
  };
  readonly "layers.turnOff.doneAll": { readonly count: number };
  readonly "layers.turnOff.undoAll": { readonly count: number };
  readonly "layers.turnOff.doneGroup": {
    readonly count: number;
    readonly group: string;
  };
  readonly "layers.turnOff.undoGroup": {
    readonly count: number;
    readonly group: string;
  };
  readonly "layers.key.toggle": { readonly count: number };
  readonly "layers.key.chip": { readonly count: number };
  readonly "layers.key.showing": { readonly time: string };
  readonly "layers.key.nameKey": { readonly name: string };
  readonly "layers.time.status": {
    readonly slot: string;
    readonly newest: string;
  };
  // Definition text: layer and basemap fields, keyboard help
  readonly "host.map.keyInstruction": {
    readonly keys: string;
    readonly description: string;
  };
  // The privacy page: a placeholder stands for an element the page supplies
  readonly "privacy.updated": { readonly date: string };
  readonly "privacy.storage.body": {
    readonly localStorage: string;
    readonly themeKey: string;
    readonly tourKey: string;
    readonly keyPrefix: string;
    readonly docsPath: string;
    readonly docsThemeKey: string;
  };
  readonly "privacy.analytics.body": {
    readonly scriptHost: string;
    readonly beaconHost: string;
  };
  readonly "privacy.errors.body": { readonly exampleUrl: string };
  readonly "privacy.hosting.body": { readonly link: string };
  readonly "privacy.contact.body": {
    readonly email: string;
    readonly issues: string;
  };
}

/**
 * The parameters every {@link MessageKey} takes, keyed by the key itself.
 * A key without a required count can accept one for another language's forms.
 */
export type MessageParams = {
  readonly [K in MessageKey]: (K extends keyof MessageParamOverrides
    ? MessageParamOverrides[K]
    : object) & { readonly count?: number };
};

/**
 * What a placeholder can be filled with. A number is formatted for
 * `formatLocale(catalogue)` (grouping, decimal separator and digits), a
 * `Date` as a UTC day in words for the same locale, and a list of strings
 * with `Intl.ListFormat` for the plain language.
 */
export type MessageValue = string | number | Date | readonly string[];

/**
 * The parameters a {@link Message} carries: those of the key, except that a
 * text placeholder may also hold another message, which is formatted first
 * (a distance inside `"Total distance {distance}"`), and a list of strings
 * may hold messages among its items. A key with no other placeholders can
 * still take an optional count.
 */
export type MessageArgs<P> =
  P extends Record<string, never>
    ? P
    : {
        readonly [Name in keyof P]: P[Name] extends string
          ? P[Name] | Message | HostText
          : P[Name] extends readonly string[]
            ? readonly MessagePart[]
            : P[Name];
      };

/**
 * A piece of text as a key and its parameters, with no language chosen yet.
 * Pure helpers return these instead of English, and the one place that shows
 * or announces the text formats it with the active catalogue (see
 * `formatMessage`). `Message` with no argument is any message.
 */
export type Message<K extends MessageKey = MessageKey> = K extends MessageKey
  ? {
      readonly key: K;
      readonly params: MessageArgs<MessageParams[K]>;
    }
  : never;

/**
 * Text that fills a string placeholder of a {@link Message}: plain text, a
 * nested message, or a {@link HostText} that the one place that speaks the
 * sentence translates. Use it for a definition's name in an announcement.
 */
export type MessagePart = string | Message | HostText;

/**
 * Formats text for one language. The SDK's dependency-free default is
 * `createMessageCatalogue`; a host may wire a message-format library of its
 * own behind this same shape.
 */
export interface MessageCatalogue {
  /** BCP 47 tag of the language this instance speaks, for example "en-GB" or "af". */
  readonly language: string;
  /** Optional host translations for layer templates, units and labels. */
  readonly layerTemplates?: Readonly<Record<string, string>>;
  /**
   * Optional translations of a host's own definition text, by the `key` of a
   * {@link HostText}. An entry replaces that text's source; a key with no own
   * entry, or a blank one, shows the source text.
   */
  readonly definitionTexts?: Readonly<Record<string, string>>;
  /**
   * An `Intl` numbering system, for example "latn", that numbers and dates
   * are written in instead of the language's own digits. Unset, they follow
   * the language's `Intl` defaults. Coordinates are always ASCII. Format with
   * `formatLocale(catalogue)` rather than `language` to honour it.
   */
  readonly numberingSystem?: string;
  /**
   * Looks up a key, substitutes its parameters (written `{name}` in the
   * string), and falls back with a single `console.warn` per missing key
   * when the active catalogue lacks it. The dependency-free default uses
   * English unless its host supplies another fallback language.
   */
  t<K extends MessageKey>(key: K, params: MessageParams[K]): string;
  /**
   * As `t`, but first picks a form with `Intl.PluralRules` when the
   * selected value has plural forms, using that value's language. A plain
   * value is formatted as with `t`. `params` carries `count` plus the key's
   * other parameters.
   */
  plural<K extends MessageKey>(
    key: K,
    params: MessageParams[K] & { readonly count: number },
  ): string;
  /**
   * Joins items with `Intl.ListFormat`, for example "Topographic, Satellite
   * and Dark". `type` defaults to "conjunction".
   */
  list(items: readonly string[], type?: "conjunction" | "disjunction"): string;
}
