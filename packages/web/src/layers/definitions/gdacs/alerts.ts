// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeedLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../../i18n/hostMessages";

/** The parts every GDACS alert layer adds for itself. */
type OwnParts = "id" | "name" | "description" | "group" | "emptyText";

/**
 * What every GDACS alert layer shares: one feed of current events (about
 * 100, of every hazard), split into layers by event type with a filter. The
 * feed sends no `max-age`, so `cacheSeconds` lets the layers share one
 * response for five minutes. Cards show GDACS's own severity text, and the
 * alert level is a colour, a shape and words. An event's affected area loads
 * only when someone asks for it.
 */
export const GDACS_ALERTS: Omit<FeedLayerDefinition, OwnParts> = {
  attribution: [
    {
      text: "Global Disaster Alert and Coordination System, GDACS",
      href: "https://www.gdacs.org/",
    },
  ],
  disclaimer: hostText("layer.gdacs.disclaimer"),
  controls: [],
  source: {
    kind: "feed",
    url: "https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP",
    decoder: "geojson",
    cacheSeconds: 300,
    fields: {
      id: "properties.eventid",
      title: "properties.name",
      type: "properties.eventtype",
      level: "properties.alertlevel",
      score: "properties.alertscore",
      severity: "properties.severitydata.severitytext",
      country: "properties.country",
      from: "properties.fromdate",
      to: "properties.todate",
      report: "properties.url.report",
      area: "properties.url.geometry",
    },
  },
  style: {
    colour: {
      kind: "category",
      field: "level",
      categories: [
        {
          value: "Green",
          label: hostText("layer.gdacs.key.1"),
          colour: "bluish-green",
          shape: "circle",
        },
        {
          value: "Orange",
          label: hostText("layer.gdacs.key.2"),
          colour: "orange",
          shape: "square",
        },
        {
          value: "Red",
          label: hostText("layer.gdacs.key.3"),
          colour: "vermillion",
          shape: "triangle",
        },
      ],
      other: { label: hostText("layer.gdacs.key.4"), colour: "sky-blue" },
    },
  },
  card: {
    title: "{title}",
    lines: [
      "{severity}",
      "{country}",
      { key: "gdacs.card.from", text: "From {from|date}" },
      { key: "gdacs.card.lastUpdated", text: "Last updated {to|date}" },
    ],
    link: { field: "report", label: hostText("layer.gdacs.card.link") },
  },
  list: {
    secondary: {
      key: "gdacs.list.secondary",
      text: "{level} alert, {from|relative}",
    },
    sorts: [
      {
        id: "newest",
        label: hostText("layer.gdacs.sort.newest"),
        field: "from",
        direction: "desc",
      },
      {
        id: "alert",
        label: hostText("layer.gdacs.sort.alert"),
        field: "score",
        direction: "desc",
      },
    ],
  },
  detail: {
    urlField: "area",
    origins: ["https://www.gdacs.org"],
    decoder: "geojson",
    colour: "blue",
    label: hostText("layer.gdacs.detail.label"),
    dataCost: hostText("layer.gdacs.detail.dataCost"),
  },
};
