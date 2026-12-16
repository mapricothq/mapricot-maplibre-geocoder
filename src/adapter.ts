import type { CarmenGeojsonFeature, MaplibreGeocoderApi, MaplibreGeocoderApiConfig } from '@maplibre/maplibre-gl-geocoder';

export interface Attribution { source?: string; text: string; url?: string }
export interface MapricotOptions {
  /** Origin-restricted Mapricot browser key with the geocoding scope. */
  apiKey: string;
  /** Optional injected fetch, for testing or custom request handling. */
  fetch?: typeof globalThis.fetch;
  /** Called with the data credits for each successful API response. */
  onAttribution?: (credits: readonly Attribution[]) => void;
}
interface Result { id: string; label: string; name?: string; type?: string; lat: number; lon: number; source?: string; address?: Record<string, unknown> }
type Payload = { results?: Result[]; result?: Result; attribution?: Attribution[]; error?: { code?: string }; requestId?: string };

export class MapricotGeocoderError extends Error {
  constructor(public readonly status: number, public readonly code?: string, public readonly requestId?: string) {
    super('Mapricot geocoding request failed (HTTP ' + status + (code ? ', ' + code : '') + ').');
    this.name = 'MapricotGeocoderError';
  }
}

const base = 'https://api.mapricot.com';
function validPoint(lon: unknown, lat: unknown): lon is number {
  return typeof lon === 'number' && typeof lat === 'number' && Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;
}
function feature(value: Result, credits: Attribution[]): CarmenGeojsonFeature {
  if (!value || !validPoint(value.lon, value.lat) || typeof value.label !== 'string' || typeof value.id !== 'string')
    throw new Error('Invalid Mapricot geocoding result.');
  const center: [number, number] = [value.lon, value.lat];
  return { type:'Feature', id:value.id, geometry:{type:'Point',coordinates:center}, center,
    place_name:value.label, text:value.name || value.label, place_type:[value.type || 'place'],
    properties:{ mapricotId:value.id, source:value.source, address:value.address, attribution:credits } };
}

function queryParams(config: MaplibreGeocoderApiConfig, reverse = false): URLSearchParams {
  const params = new URLSearchParams();
  if (typeof config.limit === 'number' && Number.isFinite(config.limit) && config.limit >= 1) params.set('limit', String(Math.min(10, Math.floor(config.limit))));
  // MapLibre supplies BCP 47; Mapricot uses ISO 639-1.
  const parts = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : typeof value === 'string' ? value.split(/[\s,]+/) : [];
  const lang = parts(config.language)[0]?.split('-')[0]?.toLowerCase();
  if (lang && /^[a-z]{2}$/.test(lang)) params.set('lang', lang);
  if (!reverse) {
    const countries = parts(config.countries).map(x => x.trim().toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x)).slice(0,10);
    if (countries?.length) params.set('country', countries.join(','));
    // The upstream control supplies [longitude, latitude] here.
    const p = config.proximity;
    if (Array.isArray(p) && validPoint(p[0],p[1])) params.set('focus', p[1]+','+p[0]);
  }
  return params;
}
export function createMapricotGeocoderApi(options: MapricotOptions): MaplibreGeocoderApi {
  if (!options.apiKey?.startsWith('mapricot_pk_')) throw new Error('Use an origin-restricted Mapricot browser key (mapricot_pk_...). Never use a server key.');
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  const key = options.apiKey;
  async function call(path: string, params = new URLSearchParams()): Promise<{ payload: Payload; credits: Attribution[] }> {
    const url = new URL(path, base);
    url.search = params.toString();
    const response = await fetcher(url, { method:'GET', headers:{Authorization:'Bearer '+key,Accept:'application/json'}, redirect:'error', credentials:'omit', cache:'no-store' });
    let payload: Payload;
    try { payload = await response.json() as Payload; } catch { throw new MapricotGeocoderError(response.status); }
    if (!response.ok || !payload || payload.error) throw new MapricotGeocoderError(response.status, payload?.error?.code, payload?.requestId);
    const credits = Array.isArray(payload.attribution) ? payload.attribution.filter(x => x && typeof x.text === 'string') : [];
    options.onAttribution?.(credits);
    return {payload, credits};
  }
  async function search(config: MaplibreGeocoderApiConfig, path: string) {
    if (typeof config.query !== 'string' || !config.query.trim()) return [];
    const params = queryParams(config);
    params.set('q', config.query.trim());
    const {payload,credits} = await call(path,params);
    if (!Array.isArray(payload.results)) throw new Error('Invalid Mapricot response.');
    return payload.results.map(r => feature(r,credits));
  }
  return {
    async forwardGeocode(config) { return {type:'FeatureCollection', features: await search(config,'/geocoding/v1/search')}; },
    async getSuggestions(config) {
      const features = await search(config,'/geocoding/v1/autocomplete');
      return {suggestions:features.map(f => ({text:f.place_name,placeId:String(f.id)}))};
    },
    async searchByPlaceId(config) {
      if (typeof config.query !== 'string' || !/^mp_[A-Za-z0-9_-]+$/.test(config.query)) return {place:[]};
      const params=queryParams(config,true); params.delete('limit');
      const {payload,credits}=await call('/places/v1/'+encodeURIComponent(config.query),params);
      return {place:payload.result ? [feature(payload.result,credits)] : []};
    },
    async reverseGeocode(config) {
      if (!Array.isArray(config.query) || !validPoint(config.query[0], config.query[1])) return {type:'FeatureCollection',features:[]};
      const params=queryParams(config,true);
      params.set('lon',String(config.query[0])); params.set('lat',String(config.query[1]));
      const {payload,credits}=await call('/geocoding/v1/reverse',params);
      if (!Array.isArray(payload.results)) throw new Error('Invalid Mapricot response.');
      return {type:'FeatureCollection',features:payload.results.map(r=>feature(r,credits))};
    },
  };
}
