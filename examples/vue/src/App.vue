<script setup lang="ts">
import type { MapCairnMapElement, ViewState } from "@mapcairn/sdk/browser";
import { ref } from "vue";
import { BASEMAPS, CAIRNS_LAYER_ID, LAYER_SOURCE, LAYERS } from "./mapData";

const START_ZOOM = 2;
const ZOOMED_IN = 5;

// Bound to the element's `zoom`, so a change moves the map.
const zoom = ref(START_ZOOM);
// Filled by the element's `mapcairn-view-change` event.
const reportedZoom = ref<number | null>(null);
const map = ref<MapCairnMapElement | null>(null);

// Plain objects, made once: the element redraws when it is given another.
const services = { layerSource: LAYER_SOURCE };

function onViewChange(event: CustomEvent<ViewState>): void {
  reportedZoom.value = Math.round(event.detail.zoom);
}

function turnOnCairns(): void {
  map.value?.setLayerEnabled(CAIRNS_LAYER_ID, true);
}
</script>

<template>
  <div class="controls">
    <button type="button" @click="zoom = ZOOMED_IN">Zoom to {{ ZOOMED_IN }}</button>
    <button type="button" @click="turnOnCairns">Turn on the cairns layer</button>
    <output data-testid="reported-zoom">{{ reportedZoom }}</output>
  </div>
  <mapcairn-map
    ref="map"
    label="Map"
    tools="map-options"
    latitude="0"
    longitude="0"
    :zoom="zoom"
    :basemaps="BASEMAPS"
    :layers="LAYERS"
    :services="services"
    @mapcairn-view-change="onViewChange"
  ></mapcairn-map>
</template>
