import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {MapricotGeocoderControl} from '../dist/index.js';
test('actual MapLibre Geocoder control mounts, queries, renders safe credits and removes',async()=>{
  const dom=new JSDOM('<div id="container"></div>',{url:'https://example.test/'});
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Element=dom.window.Element;
  const payload={results:[{id:'mp_test',label:'<img src=x onerror=alert(1)>',lat:45,lon:-122,name:'test',type:'place'}],attribution:[{text:'<em>Credit</em>',url:'javascript:alert(1)'},{text:'OSM',url:'https://www.openstreetmap.org/copyright'}]};
  const control=new MapricotGeocoderControl({apiKey:'mapricot_pk_test',fetch:async()=>new Response(JSON.stringify(payload)),controlOptions:{countries:'US',language:'en-US',marker:false,trackProximity:false}});
  control.addTo('#container');assert.ok(document.querySelector('input'));assert.ok(document.querySelector('.mapricot-geocoder-attribution'));
  const response=await control._geocode('test');assert.equal(response.suggestions[0].placeId,'mp_test');
  const credit=document.querySelector('.mapricot-geocoder-attribution');assert.ok(credit.textContent.includes('<em>Credit</em>'));assert.equal(credit.querySelector('em'),null);assert.equal(credit.querySelector('[href^="javascript:"]'),null);assert.ok(credit.querySelector('[href="https://www.openstreetmap.org/copyright"]'));
  assert.equal(document.querySelector('img[src=x]'),null);
  control.onRemove();assert.equal(document.querySelector('input'),null);
  dom.window.close();
});
