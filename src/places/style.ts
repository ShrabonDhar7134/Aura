import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import { mix, toHex, toLab, type Theme } from '../design/palette';

export type Look = 'drawn' | 'photo';
const TILES = 'https://tiles.openfreemap.org';

/** The drawn map takes its colours from the same sky as the rest of AURA, so evening looks like evening. */
export function mapColours(t: Theme) {
  const L = toLab, k = (a: string, amt: number) => toHex(mix(L(a), t.horizon, amt)), night = t.dark;
  return night
    ? { land: k('#1d2b3a', 0.1), green: k('#1f4a3c', 0.08), sand: k('#4a4636', 0.1), water: k('#0c1c33', 0.12), road: '#3f5061', main: '#8a7650', path: '#6c8a74', wall: k('#3a4c60', 0.14), tall: k('#6a7c90', 0.18), text: '#f2efe6', halo: '#142130', rail: '#5b6c7e' }
    : { land: k('#eef0ea', 0.12), green: k('#8fc78a', 0.08), sand: k('#f0dba4', 0.08), water: k('#6fb9d6', 0.1), road: '#ffffff', main: '#ffe3a0', path: '#ffffff', wall: k('#f5efe6', 0.12), tall: k('#cdd8e0', 0.1), text: '#17303d', halo: '#ffffff', rail: '#a8b4ba' };
}

const z = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification;
const name: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];

export function mapStyle(t: Theme): StyleSpecification {
  const c = mapColours(t), src = { source: 'osm' } as const, road = { 'line-cap': 'round', 'line-join': 'round' } as const;
  return {
    version: 8, projection: { type: 'globe' }, glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      osm: { type: 'vector', url: `${TILES}/planet`, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
      earth: { type: 'raster', tileSize: 256, maxzoom: 7, tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg'], attribution: 'Earth: NASA Blue Marble' },
      photo: { type: 'raster', tileSize: 256, minzoom: 5, maxzoom: 14, tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'], attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless</a> by <a href="https://eox.at">EOX</a> (contains modified Copernicus Sentinel data 2016 and 2017)' },
      hills: { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 13, tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>' },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      { id: 'green', type: 'fill', ...src, 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['grass', 'wood', 'wetland', 'farmland'], true, false], paint: { 'fill-color': c.green, 'fill-antialias': false } },
      { id: 'sand', type: 'fill', ...src, 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': c.sand } },
      { id: 'pitch', type: 'fill', ...src, 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['pitch', 'playground', 'recreation_ground', 'stadium'], true, false], paint: { 'fill-color': c.green, 'fill-opacity': 0.7 } },
      { id: 'water', type: 'fill', ...src, 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'river', type: 'line', ...src, 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': z(8, 0.5, 16, 5) } },
      { id: 'hillshade', type: 'hillshade', source: 'hills', minzoom: 8, paint: { 'hillshade-exaggeration': 0.28, 'hillshade-shadow-color': t.dark ? '#050b14' : '#5a6b78', 'hillshade-highlight-color': t.dark ? '#33465a' : '#ffffff' } },
      { id: 'rail', type: 'line', ...src, 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['rail', 'transit'], true, false], minzoom: 11, paint: { 'line-color': c.rail, 'line-width': z(11, 0.5, 17, 3), 'line-dasharray': [3, 2] } },
      { id: 'path', type: 'line', ...src, 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['path', 'track'], true, false], minzoom: 14, layout: road, paint: { 'line-color': c.path, 'line-width': z(14, 0.6, 18, 5), 'line-opacity': 0.85 } },
      { id: 'road', type: 'line', ...src, 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['minor', 'service', 'tertiary', 'busway'], true, false], minzoom: 12, layout: road, paint: { 'line-color': c.road, 'line-width': z(12, 0.4, 16, 6, 18, 18) } },
      { id: 'main', type: 'line', ...src, 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false], minzoom: 7, layout: road, paint: { 'line-color': c.main, 'line-width': z(7, 0.5, 14, 4, 18, 26) } },
      // Photographs of the Earth lie over the drawing, and fade as the ground gets close enough to draw better.
      { id: 'earth', type: 'raster', source: 'earth', paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 1, 8.5, 0], 'raster-fade-duration': 0 } },
      { id: 'photo', type: 'raster', source: 'photo', minzoom: 5, paint: { 'raster-opacity': photoFade('drawn'), 'raster-saturation': 0.12 } },
      { id: 'way-under', type: 'line', source: 'way', layout: road, paint: { 'line-color': t.dark ? '#081420' : '#ffffff', 'line-width': z(12, 5, 17, 15) } },
      { id: 'way-other', type: 'line', source: 'other', layout: road, paint: { 'line-color': t.dark ? '#c9d6df' : '#3f5866', 'line-width': z(12, 2, 17, 5), 'line-dasharray': [0.2, 2] } },
      { id: 'way', type: 'line', source: 'way', layout: road, paint: { 'line-color': ROUTE, 'line-width': z(12, 3, 17, 9) } },
      { id: 'built', type: 'fill-extrusion', ...src, 'source-layer': 'building', minzoom: 13.5, filter: ['!=', ['get', 'hide_3d'], true], paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, c.wall, 60, c.tall],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
      { id: 'names', type: 'symbol', ...src, 'source-layer': 'transportation_name', minzoom: 14.5, layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } },
      { id: 'places', type: 'symbol', ...src, 'source-layer': 'place', maxzoom: 14.5, filter: ['match', ['get', 'class'], ['city', 'town', 'suburb', 'neighbourhood', 'quarter'], true, false], layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['match', ['get', 'class'], 'city', 17, 13] }, paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } },
    ].map((l) => l) as StyleSpecification['layers'],
  };
}
export const ROUTE = '#e8512e';
export const photoFade = (look: Look): ExpressionSpecification => (look === 'photo' ? ['interpolate', ['linear'], ['zoom'], 5.5, 0, 7.5, 1] : ['interpolate', ['linear'], ['zoom'], 5.5, 0, 7.5, 1, 12.4, 1, 13.5, 0]) as unknown as ExpressionSpecification;
