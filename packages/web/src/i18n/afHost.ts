// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { HostMessageKey } from "@mapcairn/core";

/**
 * The Afrikaans text only the reference host shows: the data layers' wording
 * (`layer.`) and the privacy page (`privacy.`). The rest of Afrikaans is the
 * SDK's `AFRIKAANS` pack, and `hostLanguages.ts` puts the two together. The
 * review is credited in `ATTRIBUTIONS.md` ("Translations"), and the register
 * is the pack's.
 */
export const AF_HOST_MESSAGES: Record<HostMessageKey, string> = {
  "layer.cyclones.name": "Tropiese siklone",
  "layer.cyclones.description":
    "Huidige tropiese storms en hul sterkste winde. Wys geraakte gebied teken die baan en windsones.",
  "layer.cyclones.emptyText":
    "Geen waarskuwings vir tropiese siklone op die oomblik nie.",
  "layer.group.floodsStormsAndDroughts": "Vloede, storms en droogtes",
  "layer.drought-alerts.name": "Droogtewaarskuwings",
  "layer.drought-alerts.description":
    "Huidige droogtes wat GDACS gradeer volgens hul impak op mense.",
  "layer.drought-alerts.emptyText":
    "Geen droogtewaarskuwings op die oomblik nie.",
  "layer.group.imagery": "Beelde",
  "layer.control.opacity": "Ondeursigtigheid",
  "layer.earthquakes.name": "Aardbewings",
  "layer.earthquakes.description":
    "Aardbewings wêreldwyd soos die US Geological Survey dit aanteken, sowat elke minuut opgedateer.",
  "layer.earthquakes.emptyText": "Geen aardbewings in hierdie tydperk nie.",
  "layer.group.earthquakesAndVolcanoes": "Aardbewings en vulkane",
  "layer.earthquakes.control.window.label": "Tydperk",
  "layer.earthquakes.control.window.option.hour": "Uur",
  "layer.earthquakes.control.window.option.day": "Dag",
  "layer.earthquakes.control.window.option.week": "Week",
  "layer.earthquakes.control.small.label": "Wys ook kleiner aardbewings",
  "layer.earthquakes.control.small.description":
    "Onder sterkte 2,5, in die afgelope dag. Tot sowat 130 KB.",
  "layer.earthquakes.key.1": "Onder 2,5",
  "layer.earthquakes.key.2": "2,5 tot 4,4",
  "layer.earthquakes.key.3": "4,5 tot 5,9",
  "layer.earthquakes.key.4": "6 tot 6,9",
  "layer.earthquakes.key.5": "7 en meer",
  "layer.earthquakes.card.link": "Besonderhede op die USGS-webwerf",
  "layer.earthquakes.sort.newest": "Nuutste",
  "layer.earthquakes.sort.strongest": "Sterkste",
  "layer.fire-alerts.name": "Brandwaarskuwings",
  "layer.fire-alerts.description":
    "Huidige veldbrande wat GDACS gradeer volgens hul impak op mense, met die gebied wat afgebrand het.",
  "layer.fire-alerts.emptyText":
    "Geen veldbrandwaarskuwings op die oomblik nie.",
  "layer.group.fires": "Brande",
  "layer.fire-hotspots-viirs.name": "Brandkolle, skerper",
  "layer.fire-hotspots-viirs.description":
    "Skerper merke (sowat 375 m) van die VIIRS-sensor op NOAA-21. Sowat vyf keer meer data.",
  "layer.control.date": "Datum",
  "layer.fire-hotspots.name": "Brandkolle",
  "layer.fire-hotspots.description":
    "Hitte, soos brande, deur die MODIS-sensor op Terra op die gekose dag gesien. Merke is sowat 1 km.",
  "layer.flood-alerts.name": "Vloedwaarskuwings",
  "layer.flood-alerts.description":
    "Huidige vloede wat GDACS gradeer volgens hul impak op mense.",
  "layer.flood-alerts.emptyText": "Geen vloedwaarskuwings op die oomblik nie.",
  "layer.imagery.name": "Satellietbeelde",
  "layer.imagery.description":
    "Daaglikse ware-kleur-prent van die aarde van NOAA-21, met daardie dag se wolke. Detail tot sowat 300 m.",
  "layer.population.name": "Waar mense woon",
  "layer.population.description":
    "Bevolkingsdigtheid in 2020, sonder Antarktika. Detail tot sowat 5 km.",
  "layer.group.people": "Mense",
  "layer.rainfall-half-hourly.name": "Reënval, elke halfuur",
  "layer.rainfall-half-hourly.description":
    "Reëntempo, uit satelliete geskat, vir die gekose halfuur; 6 tot 7 uur laat, tot sowat 10 km. In mm per uur: groen (lig) tot sowat 1, geel en oranje sowat 1 tot 4, rooi sowat 5 tot 20 en donkerrooi (swaar) oor 20, tot by 53; sneeu en ander bevrore neerslag is ligte siaan, blou en pers oor dieselfde stappe, en niks onder 0,1 word geteken nie.",
  "layer.rainfall-half-hourly.disclaimer":
    "Nie 'n voorspelling of vir waarskuwings nie. 'n Satellietskatting, growwer as radar, wat reën kan mis of oorskat. Onlangse halfure word later hersien. Gebruik jou nasionale weerdiens vir waarskuwings.",
  "layer.rainfall-half-hourly.control.time.label": "Halfuur gewys",
  "layer.rainfall-half-hourly.control.time.description":
    "'n Paar halfure het geen data nie. As teëls nie laai nie, probeer 'n ander tyd.",
  "layer.rainfall.name": "Reënval",
  "layer.rainfall.description":
    "Reëntempo, uit satelliete geskat, vir die gekose dag; 2 tot 3 dae laat, tot sowat 10 km. In mm per uur: groen (lig) tot sowat 1, geel en oranje sowat 1 tot 4, rooi sowat 5 tot 20 en donkerrooi (swaar) oor 20, tot by 53; sneeu en ander bevrore neerslag is ligte siaan, blou en pers oor dieselfde stappe, en niks onder 0,1 word geteken nie.",
  "layer.rainfall.disclaimer":
    "Nie 'n voorspelling of vir waarskuwings nie. 'n Satellietskatting, growwer as radar, wat reën kan mis of oorskat. Gebruik jou nasionale weerdiens vir waarskuwings.",
  "layer.rainfall.control.date.description":
    "'n Paar dae het geen data nie. As teëls nie laai nie, probeer die dag voor of ná.",
  "layer.sea-temperature-anomaly.name": "Seetemperatuur teenoor normaal",
  "layer.sea-temperature-anomaly.description":
    "Seetemperatuur teen die seisoenale norm: geel tot donkerrooi warmer, grys normaal, siaan tot blou koeler. Sowat 5 km detail.",
  "layer.group.oceans": "Oseane",
  "layer.volcano-alerts.name": "Vulkaanwaarskuwings",
  "layer.volcano-alerts.description":
    "Huidige vulkaanuitbarstings wat GDACS gradeer volgens hul impak op mense.",
  "layer.volcano-alerts.emptyText":
    "Geen vulkaanwaarskuwings op die oomblik nie.",
  "layer.world-countries.name": "Lande volgens bevolking",
  "layer.world-countries.description":
    "Landsgrense ingekleur volgens geskatte bevolking, van Natural Earth.",
  "layer.world-countries.disclaimer":
    "Bevolkingsyfers is skattings, nie amptelike tellings nie.",
  "layer.world-countries.emptyText": "Geen lande kon gewys word nie.",
  "layer.group.boundaries": "Grense",
  "layer.world-countries.key.1": "Onder 1 miljoen",
  "layer.world-countries.key.2": "1 tot 10 miljoen",
  "layer.world-countries.key.3": "10 tot 50 miljoen",
  "layer.world-countries.key.4": "50 tot 200 miljoen",
  "layer.world-countries.key.5": "200 miljoen en meer",
  "layer.world-countries.sort.name": "Naam",
  "layer.world-countries.sort.population": "Meeste mense",
  "layer.gdacs.disclaimer":
    "GDACS-waarskuwings is outomatiese skattings uit modelle. Kyk na amptelike bronne voordat jy iets doen.",
  "layer.gdacs.key.1": "Groen waarskuwing",
  "layer.gdacs.key.2": "Oranje waarskuwing",
  "layer.gdacs.key.3": "Rooi waarskuwing",
  "layer.gdacs.key.4": "Geen waarskuwingsvlak",
  "layer.gdacs.card.link": "Verslag op GDACS",
  "layer.gdacs.sort.newest": "Nuutste",
  "layer.gdacs.sort.alert": "Hoogste waarskuwing",
  "layer.gdacs.detail.label": "Wys geraakte gebied",
  "layer.gdacs.detail.dataCost": "sowat 300 KB",
  "privacy.title": "Privaatheidsbeleid",
  "privacy.updated": "Laas opgedateer: {date}",
  "privacy.intro":
    "MapCairn het geen gebruikersrekeninge, geen vorms en geen databasis met besoekerdata aan die bedienerkant nie. Die webwerf stoor of stuur net die volgende.",
  "privacy.cookies.heading": "Koekies",
  "privacy.cookies.body":
    "Die webwerf stel geen koekies nie. Jou instellings word eerder op jou toestel in plaaslike berging gehou, soos hieronder beskryf.",
  "privacy.storage.heading": "Plaaslike berging",
  "privacy.storage.body":
    "Jou blaaier se {localStorage} hou jou instellings: jou ligte of donker tema (onder die sleutel {themeKey}), jou eenhede, watter taal jy gekies het, of die zoemknoppies wys, of Spaar data aan is, of die kaart plat of 'n aardbol is, jou gekose basiskaart, waar die kaart laas gelaat is, en of jy op die toer by jou eerste besoek gereageer het ('n weergawenommer onder {tourKey}). Die ander sleutels begin met {keyPrefix}. Die toer self stuur niks nie; 'n laag wat jy daartydens aanskakel, laai van sy verskaffer soos hieronder beskryf. Dit bly op jou toestel en word nooit na 'n bediener gestuur nie. Waar jou blaaier 'n datasparer of 'n baie stadige verbinding rapporteer, lees die bladsy dit plaaslik om die verstek vir Spaar data te kies. Niks daarvan word êrens heen gestuur nie. Die dokumentasiewebwerf by {docsPath} hou sy eie ligte of donker keuse onder {docsThemeKey}, die sleutel wat sy raamwerk gebruik, in sy eie berging. Dit lees nie die keuse wat jy hier gemaak het nie, en soos die ander bly dit op jou toestel.",
  "privacy.analytics.heading": "Webanalise",
  "privacy.analytics.body":
    "Hierdie webwerf gebruik Cloudflare Web Analytics vir saamgevoegde tellings van bladsybesoeke. Dit gebruik geen koekies nie, maak nie 'n vingerafdruk van besoekers nie, volg jou nie oor webwerwe heen nie en stoor geen persoonlike data nie. Versoeke word gerig aan {scriptHost} en {beaconHost}.",
  "privacy.errors.heading": "Foutverslagdoening",
  "privacy.errors.body":
    "As die toepassing 'n onverwagte fout in jou blaaier teëkom, stuur dit 'n kort diagnostiese verslag na hierdie webwerf se eie bediener, waar dit in Cloudflare se bedryfslogboeke geskryf word sodat die fout reggemaak kan word. Die verslag bevat die foutboodskap, 'n stapelspoor, die bladsy se adres sonder sy navraag of die deel ná # (byvoorbeeld {exampleUrl}), en of dit 'n onopgevange fout of 'n verworpe belofte was. Dit bevat nooit die kaart se ligging of joune nie. Geen koekies, persoonlike data of blywende identifiseerders word by die verslag gevoeg nie, en dit word nie in enige databasis gestoor nie. Een bladsylaai stuur hoogstens vyf verslae, en dieselfde fout net een keer. Die produkbladsy by die webwerf se wortel voer geen skrip uit wat foute rapporteer nie, so dit stuur geen verslae nie. Die kaart en die ander bladsye stuur hulle soos hier beskryf.",
  "privacy.hosting.heading": "Gasheerlogboeke",
  "privacy.hosting.body":
    "Cloudflare, as gasheer, mag standaard versoekmetadata (IP-adres, gebruikersagent, tydstempel) as deel van normale werking aanteken. Sien {link}.",
  "privacy.hosting.link": "Cloudflare se eie privaatheidsbeleid",
  "privacy.tiles.heading": "Kaartteëls en plekkesoektog",
  "privacy.tiles.body":
    "Die basiskaart se teëlverskaffers, OpenFreeMap en, wanneer jy die Strate-basiskaart kies, die OpenStreetMap Foundation, mag teëlversoeke, insluitend jou IP-adres, aanteken as deel van die lewering van die kaart. Dit is standaard vir enige webkaart. Jou blaaier maak daardie versoeke self: dit dra jou IP-adres, sy gewone versoekopskrifte (soos sy gebruikersagent) en hierdie webwerf se adres as die verwyser, en niks wat hierdie webwerf oor jou gestoor het nie. Teëls word aangevra vir die deel van die kaart op die skerm, so die basiskaart se verskaffer, en die verskaffer van enige teëllaag wat jy aanskakel, kan sowat aflei na watter gebied jy kyk, en ná Vind my sowat waar jy is. Wanneer jy soek (deur Enter of die Soek-knoppie te druk), word jou soekvraag gestuur na OpenStreetMap se Nominatim-geokodeerdiens, wat insgelyks die soekvraag en jou IP-adres mag aanteken. Terwyl jy tik, word die teks tot nou toe ook gestuur na Photon, 'n geokodeerdiens wat soek terwyl jy tik en wat komoot op OpenStreetMap-data bedryf, om plekke voor te stel. 'n Versoek gaan uit elke keer as jy ophou tik nadat jy minstens drie karakters getik het, so een soektog kan verskeie gedeeltelike weergawes daarvan stuur, en Photon mag hulle saam met jou IP-adres aanteken. Jou blaaier stuur geen koekies saam met hierdie versoeke nie. 'n Soektog of 'n adresopsoek wat na Nominatim gestuur word, dra ook hierdie webwerf se adres as die verwyser: net die webwerf se adres, nie die bladsy waarop jy is nie, omdat die diens daarom vra. Die voorstelle wat na Photon gestuur word, dra geen verwyser nie. As jy 'n voorstel kies, word niks meer gestuur nie, en as voorstelle ophou werk, soek Enter en die Soek-knoppie steeds deur Nominatim. 'n Soektog wat as koördinate gelees word — 'n paar desimale grade of grade, minute en sekondes, 'n UTM-verwysing of 'n MGRS-verwysing — word in jou blaaier gelees en nie na die geokodeerder gestuur nie; om die plek te wys, vra kaartteëls vir daardie gebied aan, soos enige kaartbeweging. Teks wat nie as koördinate gelees word nie, soos 'n tikfout of 'n verwysing buite bereik, word op naam gesoek. As 'n assistent in jou blaaier hierdie webwerf se soek- of meetgereedskap gebruik (deur WebMCP), word die plekname wat dit gee op dieselfde manier na Nominatim gestuur, en koördinate word weer in jou blaaier gelees.",
  "privacy.layers.heading": "Datalae",
  "privacy.layers.body":
    "Elke datalaag is af totdat jy dit aanskakel, en niks word voor dit aangevra nie. Wanneer jy 'n laag aanskakel, sy beheer verander of Probeer weer druk, gaan 'n versoek van jou blaaier reguit na daardie laag se verskaffer, wat dit saam met jou IP-adres mag aanteken: die US Geological Survey (USGS) vir aardbewings, NASA se Global Imagery Browse Services vir sy beeldlae (satellietbeelde, reënval, brandkolle, waar mense woon, die aarde snags en seetemperatuur), die Global Disaster Alert and Coordination System (GDACS) vir waarskuwings oor brande, vloede, tropiese siklone, vulkane en droogtes, en die jsDelivr-CDN vir die landsgrense. Wys geraakte gebied stuur nog een versoek na GDACS, net vir daardie gebeurtenis. Teëllae vra prente aan vir die deel van die kaart waarna jy kyk, so die verskaffer kan sowat aflei waarheen jy kyk. Hulle teëlversoeke dra geen verwyser nie, anders as basiskaartteëlversoeke, wat hierdie webwerf se adres as die verwyser behou omdat 'n basiskaartverskaffer daarom kan vra. Niks gaan deur hierdie webwerf nie, en niks word gestoor buiten die bladsy wat jy oop het nie. Die lae wat jy aanskakel, word in die bladsyadres geskryf sodat 'n skakel gedeel kan word; hulle word nêrens anders heen gestuur nie. As jy 'n skakel oopmaak wat lae aan het, word daardie lae dadelik aangevra, omdat die skakel hulle aanskakel.",
  "privacy.pins.heading": "Speldadresse",
  "privacy.pins.body":
    "As jy 'n speld plaas, word niks gestuur nie. 'n Speld se adres word net opgesoek wanneer jy op die speld Soek adres op druk. Dit stuur die speld se ligging, afgerond tot sowat 11 m, na OpenStreetMap se Nominatim-diens, wat dit saam met jou IP-adres en hierdie webwerf se adres as die verwyser mag aanteken.",
  "privacy.routes.heading": "Roetes en reistydgebiede",
  "privacy.routes.body":
    "As jy 'n roete of 'n reistydgebied vra, gaan die versoek na die openbare Valhalla-roetediens by valhalla1.openstreetmap.de, wat die FOSSGIS-gemeenskap bedryf en wat op OpenStreetMap-data gebou is. Dit stuur die roete se koördinate (sy stoppe, of die beginpunt van 'n reistydgebied) en die manier van reis. Jou blaaier maak die versoek self, dus ontvang die bediener ook jou IP-adres, sy gewone versoekopskrifte (soos sy gebruikersagent) en hierdie webwerf se adres as die verwyser: net die webwerf se adres, nie die bladsy waarop jy is nie en niks wat hierdie webwerf gestoor het nie. Die bediener mag dit alles aanteken. Niks word gestuur voordat jy vra nie. MapCairn stoor niks oor die versoek nie, en die resultate word nie gestoor of in die bladsyadres gesit nie.",
  "privacy.location.heading": "Jou ligging",
  "privacy.location.body":
    "Die Vind my-knoppie vra jou blaaier net vir jou ligging wanneer jy dit druk. Die ligging word gebruik om te wys waar jy op die kaart is. Dit word nie na hierdie webwerf gestuur nie en word nie gestoor nie.",
  "privacy.contact.heading": "Kontak",
  "privacy.contact.body":
    "Vir 'n vraag of bekommernis oor privaatheid, skryf aan {email}, of maak 'n kwessie oop op {issues}.",
  "privacy.contact.issuesLink": "GitHub",
  "privacy.backToProduct": "Terug na die produkbladsy",
  "privacy.back": "Terug na die kaart",
};
