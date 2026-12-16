import MaplibreGeocoder, { type MaplibreGeocoderOptions, type CarmenGeojsonFeature, type MaplibreGeocoderSuggestion } from '@maplibre/maplibre-gl-geocoder';
import type { Map } from 'maplibre-gl';
import { createMapricotGeocoderApi, type Attribution, type MapricotOptions } from './adapter.js';

export * from './adapter.js';
export interface MapricotControlOptions extends MapricotOptions {
  controlOptions?: MaplibreGeocoderOptions;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
function renderResult(item: CarmenGeojsonFeature | MaplibreGeocoderSuggestion): string {
  return '<div class="maplibregl-ctrl-geocoder--suggestion"><span>' + escapeHtml('place_name' in item ? item.place_name : item.text) + '</span></div>';
}

export class MapricotGeocoderControl extends MaplibreGeocoder {
  private creditElement?: HTMLElement;
  private credits: Attribution[];
  constructor(options: MapricotControlOptions) {
    const credits: Attribution[] = [];
    const api = createMapricotGeocoderApi({...options,onAttribution: responseCredits => {
      for (const credit of responseCredits) if (!credits.some(c => c.text===credit.text && c.url===credit.url)) credits.push(credit);
      this.refreshCredits();
      options.onAttribution?.(responseCredits);
    }});
    super(api, {
      showResultsWhileTyping:true, debounceSearch:300,minLength:3,limit:5,trackProximity:true,reverseGeocode:true,
      placeholder:'Search for an address or place', enableEventLogging:false,
      render:renderResult,popupRender:item=>escapeHtml(item.place_name),
      ...options.controlOptions,
    });
    this.credits=credits;
  }
  onAdd(map?: Map): HTMLElement {
    const element=super.onAdd(map);
    this.creditElement=document.createElement('div');
    this.creditElement.className='mapricot-geocoder-attribution';
    this.creditElement.style.cssText='font-size:11px;line-height:1.4;padding:2px 8px;background:white;color:#444;overflow-wrap:anywhere;';
    this.creditElement.setAttribute('aria-label','Geocoding data attribution');
    element.append(this.creditElement);
    this.refreshCredits();
    return element;
  }
  onRemove(): this {
    this.creditElement=undefined;
    super.onRemove();
    return this;
  }
  private refreshCredits() {
    const el=this.creditElement;
    if (!el) return;
    el.replaceChildren();
    const link=document.createElement('a');
    link.href='https://mapricot.com/docs/attribution/';
    link.textContent='Geocoding data credits';
    link.target='_blank';link.rel='noopener noreferrer';
    el.append(link);
    for (const credit of this.credits) {
      el.append(document.createTextNode(' · '));
      let url:URL|undefined;
      try { if(credit.url) url=new URL(credit.url); } catch { /* display text only */ }
      if (url?.protocol==='https:') {
        const a=document.createElement('a');a.href=url.href;a.textContent=credit.text;a.target='_blank';a.rel='noopener noreferrer';el.append(a);
      } else { el.append(document.createTextNode(credit.text)); }
    }
  }
}

export function createMapricotGeocoder(options:MapricotControlOptions):MapricotGeocoderControl { return new MapricotGeocoderControl(options); }
