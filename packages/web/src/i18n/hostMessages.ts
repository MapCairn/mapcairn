// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { HostText } from "@mapcairn/core";

/**
 * The reference site's own words, in English: the privacy page, the About
 * block, the notes the map shows, the error pages and the data layers'
 * names and descriptions. They are the site's, not the SDK's, so they are
 * not in `MessageKey` and an adopter who translates the SDK never sees them.
 * A `{name}` is a placeholder that `hostMessage` fills.
 */
export const HOST_MESSAGES = {
  "ui.skipToMap": "Skip to map",
  "app.reload": "Reload",
  "app.loadingMap": "Loading the map",
  "app.error.notFound.title": "Page not found",
  "app.error.notFound.message":
    "Nothing at this address. Check the link, or go back to the map.",
  "app.error.notFound.link": "Go to the map",
  "app.error.unexpected.title": "Something went wrong",
  "app.error.unexpected.message":
    "MapCairn stopped unexpectedly. Reload to start again. Settings are kept.",
  "app.banner.engineStopped":
    "The map stopped working. Reload the page to try again.",
  "layer.cyclones.name": "Tropical cyclones",
  "layer.cyclones.description":
    "Current tropical storms and their strongest winds. Show affected area draws the track and wind zones.",
  "layer.cyclones.emptyText": "No tropical cyclone alerts right now.",
  "layer.group.floodsStormsAndDroughts": "Floods, storms and droughts",
  "layer.drought-alerts.name": "Drought alerts",
  "layer.drought-alerts.description":
    "Current droughts that GDACS rates for their impact on people.",
  "layer.drought-alerts.emptyText": "No drought alerts right now.",
  "layer.group.imagery": "Imagery",
  "layer.control.opacity": "Opacity",
  "layer.earthquakes.name": "Earthquakes",
  "layer.earthquakes.description":
    "Earthquakes recorded by the US Geological Survey worldwide, updated about every minute.",
  "layer.earthquakes.emptyText": "No earthquakes in this period.",
  "layer.group.earthquakesAndVolcanoes": "Earthquakes and volcanoes",
  "layer.earthquakes.control.window.label": "Period",
  "layer.earthquakes.control.window.option.hour": "Hour",
  "layer.earthquakes.control.window.option.day": "Day",
  "layer.earthquakes.control.window.option.week": "Week",
  "layer.earthquakes.control.small.label": "Include smaller earthquakes",
  "layer.earthquakes.control.small.description":
    "Below magnitude 2.5, in the past day. Up to about 130 KB.",
  "layer.earthquakes.key.1": "Below 2.5",
  "layer.earthquakes.key.2": "2.5 to 4.4",
  "layer.earthquakes.key.3": "4.5 to 5.9",
  "layer.earthquakes.key.4": "6 to 6.9",
  "layer.earthquakes.key.5": "7 and above",
  "layer.earthquakes.card.link": "Details on the USGS site",
  "layer.earthquakes.sort.newest": "Newest",
  "layer.earthquakes.sort.strongest": "Strongest",
  "layer.fire-alerts.name": "Fire alerts",
  "layer.fire-alerts.description":
    "Current wildfires that GDACS rates for their impact on people, with the area burnt.",
  "layer.fire-alerts.emptyText": "No wildfire alerts right now.",
  "layer.group.fires": "Fires",
  "layer.fire-hotspots-viirs.name": "Fire hotspots, sharper",
  "layer.fire-hotspots-viirs.description":
    "Sharper marks (about 375 m) from the VIIRS sensor on NOAA-21. About five times more data.",
  "layer.control.date": "Date",
  "layer.fire-hotspots.name": "Fire hotspots",
  "layer.fire-hotspots.description":
    "Heat seen by the MODIS sensor on Terra on the chosen day, such as fires. Marks are about 1 km.",
  "layer.flood-alerts.name": "Flood alerts",
  "layer.flood-alerts.description":
    "Current floods that GDACS rates for their impact on people.",
  "layer.flood-alerts.emptyText": "No flood alerts right now.",
  "layer.imagery.name": "Satellite imagery",
  "layer.imagery.description":
    "A daily true-colour picture of Earth from NOAA-21, with that day's clouds. Detail to about 300 m.",
  "layer.population.name": "Where people live",
  "layer.population.description":
    "Population density in 2020, without Antarctica. Detail to about 5 km.",
  "layer.group.people": "People",
  "layer.rainfall-half-hourly.name": "Rainfall, half-hourly",
  "layer.rainfall-half-hourly.description":
    "Satellite rain-rate estimate for the chosen half hour, delayed by 6 to 7 hours, to about 10 km.",
  "layer.rainfall-half-hourly.disclaimer":
    "Not a forecast or for warnings. A satellite estimate, coarser than radar, that can miss or overstate rain. Recent half hours are revised later. For warnings, use your national weather service.",
  "layer.rainfall-half-hourly.control.time.label": "Half hour shown",
  "layer.rainfall-half-hourly.control.time.description":
    "A few half hours have no data. If tiles fail to load, try another time.",
  "layer.rainfall.name": "Rainfall",
  "layer.rainfall.description":
    "Satellite rain-rate estimate for the chosen day, delayed by 2 to 3 days, to about 10 km.",
  "layer.rainfall.disclaimer":
    "Not a forecast or for warnings. A satellite estimate, coarser than radar, that can miss or overstate rain. For warnings, use your national weather service.",
  "layer.rainfall.control.date.description":
    "A few days have no data. If tiles fail to load, try the day before or after.",
  "layer.rainfall.key.1": "Light, up to about 1 mm per hour: green",
  "layer.rainfall.key.2": "About 1 to 4: yellow and orange",
  "layer.rainfall.key.3": "About 5 to 20: red",
  "layer.rainfall.key.4": "Heavy, over 20, up to 53: dark red",
  "layer.rainfall.key.5":
    "Snow and other frozen precipitation: pale cyan, blue and purple, over the same steps",
  "layer.rainfall.key.6": "Below 0.1: not drawn",
  "layer.sea-temperature-anomaly.name": "Sea temperature compared with normal",
  "layer.sea-temperature-anomaly.description":
    "Sea temperature against the seasonal norm: yellow to dark red warmer, grey normal, cyan to blue cooler. About 5 km detail.",
  "layer.group.oceans": "Oceans",
  "layer.volcano-alerts.name": "Volcano alerts",
  "layer.volcano-alerts.description":
    "Current volcanic eruptions that GDACS rates for their impact on people.",
  "layer.volcano-alerts.emptyText": "No volcano alerts right now.",
  "layer.world-countries.name": "Countries by population",
  "layer.world-countries.description":
    "Country outlines shaded by estimated population, from Natural Earth.",
  "layer.world-countries.disclaimer":
    "Population figures are estimates, not official counts.",
  "layer.world-countries.emptyText": "No countries could be shown.",
  "layer.group.boundaries": "Boundaries",
  "layer.world-countries.key.1": "Under 1 million",
  "layer.world-countries.key.2": "1 to 10 million",
  "layer.world-countries.key.3": "10 to 50 million",
  "layer.world-countries.key.4": "50 to 200 million",
  "layer.world-countries.key.5": "200 million and above",
  "layer.world-countries.sort.name": "Name",
  "layer.world-countries.sort.population": "Most people",
  "layer.gdacs.disclaimer":
    "GDACS alerts are automatic estimates from models. Check official sources before you act.",
  "layer.gdacs.key.1": "Green alert",
  "layer.gdacs.key.2": "Orange alert",
  "layer.gdacs.key.3": "Red alert",
  "layer.gdacs.key.4": "No alert level",
  "layer.gdacs.card.link": "Report on GDACS",
  "layer.gdacs.sort.newest": "Newest",
  "layer.gdacs.sort.alert": "Highest alert",
  "layer.gdacs.detail.label": "Show affected area",
  "layer.gdacs.detail.dataCost": "about 300 KB",
  "palette.site.source": "Source code",
  "palette.site.sourceDetail": "Opens GitHub",
  "host.notes.privacy":
    "No accounts or cookies. Text you type in search goes to Photon (komoot) for suggestions; Search sends it to Nominatim (OpenStreetMap). Tiles and layers come from their providers. Settings stay on this device.",
  "host.notes.pinLookup":
    "Sends the pin's position, to about 11 m, and this site's address as the referrer, to OpenStreetMap's Nominatim service.",
  "host.notes.routing":
    "Only when you ask: the stops (the first, for a travel-time area), how you travel, your IP address and this site's address as referrer go to FOSSGIS's Valhalla service (OpenStreetMap data).",
  "host.credits.fixTheMap": "Fix the map",
  "host.credits.about": "About MapCairn",
  "host.title.map": "Interactive map",
  "privacy.title": "Privacy policy",
  "privacy.updated": "Last updated: {date}",
  "privacy.intro":
    "MapCairn has no user accounts, no forms and no server-side database of visitor data. The site stores or sends only the following.",
  "privacy.backToProduct": "Back to the product page",
  "privacy.back": "Back to the map",
  "privacy.cookies.heading": "Cookies",
  "privacy.cookies.body":
    "The site sets no cookies. Your settings are kept in local storage on your device instead, as described below.",
  "privacy.storage.heading": "Local storage",
  "privacy.storage.body":
    "Your browser's {localStorage} keeps your settings: your light or dark theme (under the key {themeKey}), your units, which language you chose, whether the zoom buttons show, whether the map is flat or a globe, your chosen basemap, and where the map was last left. The other keys start with {keyPrefix}. These stay on your device and are never sent to a server. The documentation site at {docsPath} keeps its own light or dark choice under {docsThemeKey}, the key its framework uses, in its own storage. It does not read the choice you made here, and like the others it stays on your device.",
  "privacy.analytics.heading": "Analytics",
  "privacy.analytics.body":
    "This site uses Cloudflare Web Analytics for aggregate page-view counts. It is cookieless, does not fingerprint visitors, does not track you across sites and stores no personal data. Requests are made to {scriptHost} and {beaconHost}. The documentation site and the Storybook workbench at storybook.mapcairn.org use the same cookieless analytics. The documentation site also answers a read-only endpoint at docs.mapcairn.org/mcp for coding agents. Its logs keep the request headers (your address and user agent), the country, the status and the time, and one request in ten is traced. They do not keep the request body or what was searched for, and Cloudflare holds them for no more than seven days.",
  "privacy.errors.heading": "Error reporting",
  "privacy.errors.body":
    "If the app hits an unexpected error in your browser, it sends a short diagnostic report to this site's own server, where it is written to Cloudflare's operational logs so the fault can be fixed. The report holds the error message, a stack trace, the page's address without its query or the part after # (for example {exampleUrl}), and whether it was an uncaught error or a rejected promise. It never includes the map's position or yours. No cookies, personal data or persistent identifiers are attached to the report, and it is not stored in any database. One page load sends at most five reports, and the same error only once. The product page at the site's root runs no script that reports errors, so it sends no reports. The map and the other pages send them as described here.",
  "privacy.hosting.heading": "Hosting logs",
  "privacy.hosting.body":
    "Cloudflare, as host, may log standard request metadata (IP address, user agent, timestamp) as part of normal operation. See {link}.",
  "privacy.hosting.link": "Cloudflare's own privacy policy",
  "privacy.tiles.heading": "Map tiles and location search",
  "privacy.tiles.body":
    "The basemap tile providers, OpenFreeMap and, when you choose the Streets basemap, the OpenStreetMap Foundation, may log tile requests, including your IP address, as part of serving the map. This is standard for any web map. Your browser makes those requests itself: they carry your IP address, its usual request headers (such as its user agent) and this site's address as the referrer, and nothing this site has stored about you. Tiles are requested for the part of the map on screen, so the basemap's provider, and the provider of any tile layer you turn on, can tell roughly which area you are looking at, and after Locate me roughly where you are. When you search (by pressing Enter or the Search button), your query is sent to OpenStreetMap's Nominatim geocoding service, which may likewise log the query and your IP address. As you type, the text so far is also sent to Photon, a search-as-you-type geocoding service that komoot runs on OpenStreetMap data, to suggest places. A request goes out each time you pause after typing at least three characters, so one search can send several partial versions of it, and Photon may log them with your IP address. Your browser sends no cookies with these requests. A search or an address lookup sent to Nominatim also carries this site's address as the referrer: the address of the site only, not the page you are on, because the service asks for one. The suggestions sent to Photon carry no referrer. Picking a suggestion sends nothing more, and if suggestions stop working, Enter and the Search button still search through Nominatim. A search that reads as coordinates — a pair of decimal degrees or degrees, minutes and seconds, a UTM reference or an MGRS reference — is read in your browser and is not sent to the geocoder; showing the place requests map tiles for that area, as any move of the map does. Text that does not read as coordinates, such as a typo or a reference that is out of range, is searched by name.",
  "privacy.layers.heading": "Data layers",
  "privacy.layers.body":
    "Every data layer is off until you turn it on, and nothing is requested before that. Turning a layer on, changing its controls or pressing Try again sends a request from your browser straight to that layer's provider, which may log it with your IP address: the US Geological Survey (USGS) for earthquakes, NASA's Global Imagery Browse Services for its imagery layers (satellite imagery, rainfall, fire hotspots, where people live, Earth at night and sea temperature), the Global Disaster Alert and Coordination System (GDACS) for fire, flood, tropical cyclone, volcano and drought alerts, and the jsDelivr content delivery network for the country boundaries. Show affected area sends one more request to GDACS for that event only. Tile layers request images for the part of the map you are looking at, so the provider can tell roughly where you are looking. Their tile requests carry no referrer, unlike basemap tile requests, which keep this site's address as the referrer because a basemap provider may ask for one. Nothing passes through this site, and nothing is stored beyond the page you have open. The layers you turn on are written into the page address so a link can be shared; they are not sent anywhere else. Opening a link that has layers turned on requests those layers straight away, because the link turns them on.",
  "privacy.pins.heading": "Pin addresses",
  "privacy.pins.body":
    "Dropping a pin sends nothing. A pin's address is looked up only when you press Look up address on the pin. That sends the pin's position, rounded to about 11 m, to OpenStreetMap's Nominatim service, which may log it with your IP address and this site's address as the referrer.",
  "privacy.routes.heading": "Routes and travel-time areas",
  "privacy.routes.body":
    "When you ask for a route or a travel-time area, the request goes to the public Valhalla routing service at valhalla1.openstreetmap.de, run by the FOSSGIS community and built on OpenStreetMap data. It sends the route's coordinates (its stops, or the origin of a travel-time area) and the travel mode. Your browser makes the request itself, so the server also receives your IP address, its usual request headers (such as its user agent) and this site's address as the referrer: the address of the site only, not the page you are on or anything this site has stored. The server may log all of this. Nothing is sent before you ask. MapCairn stores nothing about the request, and the results are not saved or put in the page address.",
  "privacy.location.heading": "Your location",
  "privacy.location.body":
    "The Locate me button asks your browser for your position only when you press it. The position is used to show where you are on the map. It is not sent to this site and is not stored.",
  "privacy.contact.heading": "Contact",
  "privacy.contact.body":
    "For a question or concern about privacy, write to {email}, or open an issue on {issues}.",
  "privacy.contact.issuesLink": "GitHub",
  "host.about.heading": "About",
  "host.about.text": "Open source software under the Apache-2.0 licence.",
  "host.about.link": "View the source code and licence on GitHub",
  "host.about.product": "About MapCairn, the SDK behind this map",
  "host.about.docs": "Documentation",
  "host.about.blog": "Blog",
  "host.map.noScript": "The map needs JavaScript.",
  "host.map.summary":
    "The MapCairn playground is an interactive map built with the MapCairn SDK. Search for places or coordinates, draw, measure and export shapes, compare basemaps and turn on open data layers.",
} as const satisfies Readonly<Record<string, string>>;

/** A key of {@link HOST_MESSAGES}. */
export type HostMessageKey = keyof typeof HOST_MESSAGES;

/** The values of the `{name}` placeholders in a host message. */
export type HostMessageParams = Readonly<Record<string, string>>;

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * The English text of a host message, with each `{name}` replaced by the value
 * in `params`. A placeholder with no value is left as written.
 */
export function hostMessage(
  key: HostMessageKey,
  params: HostMessageParams = {},
): string {
  return HOST_MESSAGES[key].replace(
    PLACEHOLDER,
    (placeholder, name: string) => params[name] ?? placeholder,
  );
}

/**
 * A host message as the `HostText` a definition takes: the key and the English
 * text, which the SDK shows unless the catalogue has a translation for the key.
 */
export function hostText(key: HostMessageKey): HostText {
  return { key, text: HOST_MESSAGES[key] };
}
