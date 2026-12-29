import { geoArea, geoMercator, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import type { MapTheme } from './films';
import { HISTORY_DATA_COMMIT, snapshotYears, snapshotName } from './historical-years';

const W = 960, H = 540;
const source = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/' + HISTORY_DATA_COMMIT + '/geojson/';
type Shape = { type: 'Feature'; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown }; properties: { NAME?: unknown; SUBJECTO?: unknown; BORDERPRECISION?: unknown } };
export type HistoricalShape = { key: string; name: string; d: string; x: number; y: number; area: number; group: string; approximate: boolean; highlighted: boolean };
export type HistoricalLayer = { year: number; shapes: HistoricalShape[] };

function parseFeatures(value: unknown): Shape[] {
  if (!value || typeof value !== 'object' || !('type' in value) || value.type !== 'FeatureCollection' || !('features' in value) || !Array.isArray(value.features) || value.features.length > 4000) throw new Error('Invalid historical data');
  return value.features.filter((f): f is Shape => f?.type === 'Feature' && f.properties && typeof f.properties.NAME === 'string' && ['Polygon', 'MultiPolygon'].includes(f.geometry?.type) && Array.isArray(f.geometry.coordinates));
}

function rewind(f: Shape): GeoPermissibleObjects {
  // GeoJSON RFC and d3 spherical winding differ. Reverse whole polygons when
  // the source describes the complement of a normal country polygon.
  const obj = f as unknown as GeoPermissibleObjects;
  if (geoArea(obj) <= Math.PI * 2) return obj;
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const reversed = (polygons as number[][][][]).map(poly => poly.map(ring => [...ring].reverse()));
  return { ...f, geometry: { ...f.geometry, coordinates: f.geometry.type === 'Polygon' ? reversed[0] : reversed } } as unknown as GeoPermissibleObjects;
}

export function projectHistoricalLayer(data: unknown, year: number, text: string, focus?: MapTheme['focus']): HistoricalLayer {
  const projection = focus
    ? geoMercator().fitExtent([[30, 26], [W - 30, H - 45]], { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[focus[0], focus[1]], [focus[0], focus[3]], [focus[2], focus[3]], [focus[2], focus[1]], [focus[0], focus[1]]]] } })
    : geoNaturalEarth1().fitExtent([[18, 24], [W - 18, H - 45]], { type: 'Sphere' });
  projection.precision(0.8).clipExtent([[-30, -30], [W + 30, H + 30]]);
  const path = geoPath(projection);
  const normalized = text.toLocaleLowerCase('en');
  const shapes: HistoricalShape[] = [];
  for (const [index, feature] of parseFeatures(data).entries()) {
    try {
      const geometry = rewind(feature);
      const d = path(geometry);
      const area = path.area(geometry);
      const [x, y] = path.centroid(geometry);
      if (!d || area < 1 || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      const name = String(feature.properties.NAME).slice(0, 120);
      const group = String(feature.properties.SUBJECTO || name).slice(0, 120);
      const lowerName = name.toLocaleLowerCase('en');
      const highlighted = lowerName.length >= 4 && normalized.includes(lowerName);
      shapes.push({ key: String(index), name, group, d: d.replace(/-?\d+\.\d+/g, n => String(Math.round(Number(n) * 10) / 10)), x, y, area, approximate: Number(feature.properties.BORDERPRECISION ?? 1) < 3, highlighted });
    } catch { /* malformed feature: omit, never substitute invented boundaries */ }
  }
  if (!shapes.length) throw new Error('No historical boundaries visible');
  return { year, shapes };
}

const requests = new Map<number, Promise<unknown>>();
async function fetchSnapshot(year: number) {
  const file = snapshotName(year);
  const existing = requests.get(year);
  if (existing) return existing;
  const pending = (async () => {
    for (const url of ['/history-assets/maps/' + file, source + file]) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        if (!response.ok) continue;
        const data = await response.json();
        if (!parseFeatures(data).length) continue;
        return data;
      } catch { /* try upstream after local cache */ }
    }
    throw new Error('Historical map unavailable');
  })();
  requests.set(year, pending);
  // Limit in-memory full GeoJSON cache for long videos.
  if (requests.size > 6) requests.delete(requests.keys().next().value!);
  pending.catch(() => { if (requests.get(year) === pending) requests.delete(year); });
  return pending;
}

type MapFrame = { voiceText?: string; historyTheme?: MapTheme; historyMapPhase?: string };
export async function prepareHistoricalMaps<T extends MapFrame>(frames: T[], onStatus?: (message: string) => void): Promise<T[]> {
  const out: T[] = [];
  for (const frame of frames) {
    const theme = frame.historyTheme;
    const narration = frame.voiceText ?? '';
    const years = theme?.locatorOnly ? snapshotYears(narration) : [];
    if (!theme || !years.length) { out.push(frame); continue; }
    const layers: HistoricalLayer[] = [];
    for (const year of years) {
      try {
        onStatus?.('Tarixiy xarita yuklanmoqda: ' + (year < 0 ? -year + ' BCE' : year));
        const data = await fetchSnapshot(year);
        const layer = projectHistoricalLayer(data, year, narration, theme.locations?.length ? theme.focus : undefined);
        layers.push(layer);
      } catch { /* never label a modern map as historical */ }
    }
    if (layers.length) out.push({ ...frame, historyTheme: { ...theme, historicalLayers: layers } });
    else if (!theme.locations?.length) out.push({ ...frame, historyTheme: undefined, historyMapPhase: undefined });
    else out.push(frame);
  }
  return out;
}
