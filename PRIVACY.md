# Privacy policy

_Last updated: 2026-12-08_

_This mirrors the policy on the site at `/privacy`
(`packages/web/src/app/PrivacyPage.tsx`). Keep both in sync when either
changes._

MapCairn has no user accounts, no forms and no server-side database of visitor
data. The site stores or sends only the following.

## Cookies

The site sets no cookies. Your settings are kept in local storage on your
device instead, as described below.

## Local storage

Your browser's `localStorage` keeps your settings: your light or dark theme
(under the key `mapcairn:theme`), your units, which language you chose, whether the zoom buttons
show, whether the map is flat or a globe, your chosen
basemap, and where the map was last left. The other keys
start with `mapcairn:`. These stay on your device and are
never sent to a server. The documentation site at `docs.mapcairn.org` keeps its own light or dark
choice under `theme`, the key its framework uses, in its own storage. It does
not read the choice you made here, and like the others it stays on your device.

## Analytics

This site uses Cloudflare Web Analytics for aggregate page-view counts. It is
cookieless, does not fingerprint visitors, does not track you across sites and stores
no personal data. Requests are made to
`static.cloudflareinsights.com` and `cloudflareinsights.com`. The documentation site
and the Storybook workbench at `storybook.mapcairn.org` use the same cookieless
analytics. The documentation site also answers a read-only endpoint at docs.mapcairn.org/mcp for coding agents. Its logs keep the request headers (your address and user agent), the country, the status and the time, and one request in ten is traced. They do not keep the request body or what was searched for, and Cloudflare holds them for no more than seven days.

## Error reporting

If the app hits an unexpected error in your browser, it sends a short
diagnostic report to this site's own server, where it is written to
Cloudflare's operational logs so the fault can be fixed. The report holds the
error message, a stack trace, the page's address without its query or the part
after # (for example `https://mapcairn.org/`), and whether it was
an uncaught error or a rejected promise. It never includes the map's position
or yours. No cookies, personal data or persistent identifiers are attached to
the report, and it is not stored in any database. One page load sends at most
five reports, and the same error only once. The product page at the site's root
runs no script that reports errors, so it sends no reports. The map and the
other pages send them as described here.

## Hosting logs

Cloudflare, as host, may log standard request metadata (IP address, user
agent, timestamp) as part of normal operation. See Cloudflare's own privacy
policy.

## Map tiles and location search

The basemap tile providers, OpenFreeMap and, when you choose the Streets
basemap, the OpenStreetMap Foundation, may log tile requests, including your IP
address, as part of serving the map. This is standard for any web map. Your
browser makes those requests itself: they carry your IP address, its usual
request headers (such as its user agent) and this site's address as the referrer,
and nothing this site has stored about you. Tiles are requested for the part of
the map on screen, so the basemap's provider, and the provider of any tile layer you turn on, can tell roughly
which area you are looking at, and after Locate me roughly where you are.
When you search (by pressing Enter or the Search button), your query is sent to
OpenStreetMap's Nominatim geocoding service, which may likewise log the query
and your IP address. As you type, the text so far is also sent to Photon, a
search-as-you-type geocoding service that komoot runs on OpenStreetMap data, to
suggest places. A request goes out each time you pause after typing at least
three characters, so one search can send several partial versions of it, and
Photon may log them with your IP address. Your browser sends no cookies with these requests. A search or an address lookup sent to Nominatim also carries this site's address as the referrer: the address of the site only, not the page you are on, because the service asks for one. The suggestions sent to Photon carry no referrer. Picking a suggestion sends nothing more, and if
suggestions stop working, Enter and the Search button still search through
Nominatim. A search that reads as coordinates — a pair of decimal degrees or
degrees, minutes and seconds, a UTM reference or an MGRS reference — is read
in your browser and is not sent to the geocoder;
showing the place requests map tiles for that area, as any move of the map
does. Text that does not read as coordinates, such as a typo or a reference that is out of range, is searched by name.

## Data layers

Every data layer is off until you turn it on, and nothing is requested before
that. Turning a layer on, changing its controls or pressing Try again sends a
request from your browser straight to that layer's provider, which may log it
with your IP address: the US Geological Survey (USGS) for earthquakes, NASA's
Global Imagery Browse Services for its imagery layers (satellite imagery,
rainfall, fire hotspots, where people live, Earth at night and sea
temperature), the Global Disaster Alert and Coordination System (GDACS) for fire,
flood, tropical cyclone, volcano and drought alerts, and the jsDelivr content
delivery network for the country boundaries. Show affected area sends one more
request to GDACS for that event only. Tile layers request images for the part
of the map you are looking at, so the provider can tell roughly where you are looking. Their tile requests carry no referrer, unlike basemap tile requests, which keep this site's address as the referrer because a basemap provider may ask for one. Nothing passes through this site, and nothing is stored beyond the
page you have open. The layers you turn on are written into the page address
so a link can be shared; they are not sent anywhere else. Opening a link that
has layers turned on requests those layers straight away, because the link
turns them on.

## Pin addresses

Dropping a pin sends nothing. A pin's address is looked up only when you press
Look up address on the pin. That sends the pin's position, rounded to about
11 m, to OpenStreetMap's Nominatim service, which may log it with your IP address and this site's address as the referrer.

## Routes and travel-time areas

When you ask for a route or a travel-time area, the request goes to the public
Valhalla routing service at valhalla1.openstreetmap.de, run by the FOSSGIS
community and built on OpenStreetMap data. It sends the route's coordinates
(its stops, or the origin of a travel-time area) and the travel mode. Your
browser makes the request itself, so the server also receives your IP address,
its usual request headers (such as its user agent) and this site's address as
the referrer: the address of the site only, not the page you are on or anything this site has stored.
The server may log all of this. Nothing is sent before you ask.
MapCairn stores nothing about the request, and the results are not saved or put in
the page address.

## Your location

The Locate me button asks your browser for your position only when you press
it. The position is used to show where you are on the map. It is not sent to
this site and is not stored.

## Contact

For a question or concern about privacy, write to hello@mapcairn.org, or open an issue on [GitHub](https://github.com/MapCairn/mapcairn/issues).
