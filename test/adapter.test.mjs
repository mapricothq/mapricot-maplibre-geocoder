import test from 'node:test';
import assert from 'node:assert/strict';
import {createMapricotGeocoderApi,MapricotGeocoderError} from '../dist/adapter.js';

const result={ id:'mp_test',name:'Portland',label:'Portland, USA',lat:45.5,lon:-122.6,type:'locality',source:'osm' };
const attribution=[{source:'osm',text:'© OpenStreetMap contributors',url:'https://www.openstreetmap.org/copyright'}];
function fixture(payload={results:[result],attribution},status=200) {
  const calls=[],credits=[];
  const api=createMapricotGeocoderApi({apiKey:'mapricot_pk_test',onAttribution:items=>credits.push(items),
    fetch:async (url,options)=>{calls.push({url,options});return new Response(JSON.stringify(payload),{status});}});
  return {api,calls,credits};
}
test('forward geocode maps coordinates, stable ID, Carmen fields and attribution',async()=>{
  const {api,calls,credits}=fixture();
  const response=await api.forwardGeocode({query:'Portland',limit:5,countries:['us','ca'],language:['en-US'],proximity:[-122.6,45.5]});
  const [f]=response.features;assert.equal(response.type,'FeatureCollection');
  assert.equal(f.id,'mp_test');assert.deepEqual(f.center,[-122.6,45.5]);assert.deepEqual(f.geometry.coordinates,f.center);
  assert.deepEqual(f.place_type,['locality']);assert.equal(f.text,'Portland');assert.deepEqual(f.properties.attribution,attribution);
  const [{url,options}]=calls;assert.equal(url.pathname,'/geocoding/v1/search');assert.equal(url.searchParams.get('focus'),'45.5,-122.6');assert.equal(url.searchParams.get('country'),'US,CA');assert.equal(url.searchParams.get('lang'),'en');assert.equal(url.searchParams.get('q'),'Portland');
  assert.equal(options.headers.Authorization,'Bearer mapricot_pk_test');assert.ok(!url.href.includes('mapricot_pk'));assert.equal(options.redirect,'error');assert.deepEqual(credits,[attribution]);
});
test('autocomplete returns suggestions plus stable place IDs',async()=>{
  const {api,calls}=fixture();assert.deepEqual(await api.getSuggestions({query:'port'}),{suggestions:[{text:'Portland, USA',placeId:'mp_test'}]});assert.equal(calls[0].url.pathname,'/geocoding/v1/autocomplete');
});
test('selected place ID resolves by lookup, not a different address search',async()=>{
  const {api,calls}=fixture({result,attribution});const answer=await api.searchByPlaceId({query:'mp_test',limit:5,language:'fr-CA'});assert.equal(answer.place[0].id,'mp_test');assert.equal(calls[0].url.pathname,'/places/v1/mp_test');assert.equal(calls[0].url.searchParams.get('lang'),'fr');assert.equal(calls[0].url.searchParams.has('limit'),false);
});
test('reverse coordinates are not swapped',async()=>{
  const {api,calls}=fixture();await api.reverseGeocode({query:[-122.6,45.5],proximity:[0,0],countries:'US'});assert.equal(calls[0].url.pathname,'/geocoding/v1/reverse');assert.equal(calls[0].url.searchParams.get('lat'),'45.5');assert.equal(calls[0].url.searchParams.get('lon'),'-122.6');assert.equal(calls[0].url.searchParams.has('focus'),false);
});
test('empty input and invalid IDs/coordinates never make API requests',async()=>{
  const {api,calls}=fixture();assert.deepEqual((await api.forwardGeocode({query:' '})).features,[]);assert.deepEqual((await api.reverseGeocode({query:[1,100]})).features,[]);assert.deepEqual((await api.searchByPlaceId({query:'../account'})).place,[]);assert.equal(calls.length,0);
});
test('empty results are not errors',async()=>{const {api}=fixture({results:[],attribution:[]});assert.deepEqual(await api.getSuggestions({query:'unknown'}),{suggestions:[]});});
test('errors retain safe status, code, request ID, no response text or key',async()=>{
  const {api}=fixture({error:{code:'credit_exhausted',message:'Private secret'},requestId:'test'},429);
  await assert.rejects(api.forwardGeocode({query:'Portland'}),e=>e instanceof MapricotGeocoderError&&e.status===429&&e.code==='credit_exhausted'&&e.requestId==='test'&&!e.message.includes('Private secret'));
});
test('reject server keys',()=>assert.throws(()=>createMapricotGeocoderApi({apiKey:'mapricot_sk_test'}),/browser key/));
test('malformed results fail rather than drawing wrong coordinates',async()=>{const {api}=fixture({results:[{...result,lat:999}]});await assert.rejects(api.forwardGeocode({query:'test'}),/Invalid Mapricot/);});
