# Mapricot MapLibre Geocoder

A lightweight address and place search control for MapLibre GL JS. It uses the existing open-source [MapLibre GL Geocoder](https://github.com/maplibre/maplibre-gl-geocoder) control with the [Mapricot geocoding API](https://mapricot.com/docs/geocoding/) rather than implementing a new UI.

- Search suggestions while typing, forward geocoding and reverse geocoding.
- Stable Mapricot place IDs for resolving selected suggestions.
- Map viewport focus, country, language and result-limit options.
- TypeScript declarations, origin-restricted credentials and visible data attribution.

## Install

After the package is published:

```sh
npm install mapricot-maplibre-geocoder @maplibre/maplibre-gl-geocoder maplibre-gl
```

Until then, install the local tarball created by `npm pack`, or build this repository.

## Use with MapLibre GL JS

Create a [browser API key](https://mapricot.com/docs/api-keys/) in the Mapricot dashboard with the Geocoding scope and the allowed web origin. If using Mapricot tiles, enable the Tiles scope too. Never place a server key in browser code.

Given an existing MapLibre map, add the control:

```js
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-geocoder/dist/maplibre-gl-geocoder.css';
import { createMapricotGeocoder } from 'mapricot-maplibre-geocoder';

const geocoder = createMapricotGeocoder({
  apiKey: 'mapricot_pk_REPLACE_WITH_YOUR_BROWSER_KEY',
  controlOptions: {
    maplibregl,
    placeholder: 'Search for an address',
    minLength: 3,
    debounceSearch: 300,
    limit: 5,
  },
});
map.addControl(geocoder, 'top-left');

geocoder.on('result', ({ result }) => {
  console.log(result.center, result.properties.mapricotId);
});
```

For MapLibre GL JS 6 and Vite, see the [Mapricot migration guide](https://mapricot.com/guides/mapbox-to-maplibre/) for the worker URL and map setup.

Type an address or place to see autocomplete; select a suggestion to resolve its exact ID and move the map. Enter latitude, longitude coordinates for reverse geocoding. The underlying control manages UI and default debouncing. The API returns data credits; the default control renders them as safe text/links under the search box. Keep the map's attribution control enabled and respect [attribution requirements](https://mapricot.com/docs/attribution/) when displaying results elsewhere.

## Adapter only

For existing controls import `createMapricotGeocoderApi` from `mapricot-maplibre-geocoder/adapter` and pass it to `new MaplibreGeocoder(api, options)`. The adapter provides `forwardGeocode`, `getSuggestions`, `searchByPlaceId` and `reverseGeocode`. Use `onAttribution` and each feature's `properties.attribution` to display data credits if constructing your own UI.

Mapricot currently accepts country, language, focus and limit on text search; MapLibre's bbox/type filtering options aren't mapped to unsupported API parameters. Limits are conservatively clamped at 10. Empty queries make no request. HTTP errors are surfaced, not automatically retried. Each completed query may use quota; selecting a suggestion normally makes a separate place lookup.

## Develop

Node 24 is recommended (the jsdom test requires modern Node).

```sh
npm ci
npm test
npm pack --dry-run
```

The tests compile the TypeScript, check transport and attribution with fixture responses, and mount the real MapLibre geocoder control in a DOM test. They don't call the live API and aren't a full browser/WebGL end-to-end test. Before release, test the bundled control against MapLibre GL JS in a browser with a real origin-restricted key, including a selection, reverse geocoding and credit display.

MIT licensed. Questions: https://mapricot.com/docs/geocoding/.
