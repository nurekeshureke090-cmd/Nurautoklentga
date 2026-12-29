import type { MapTheme } from './films';
import { historicalMapIntent } from './historical-years';

export type SceneRole = 'archive' | 'portrait' | 'polaroid' | 'map' | 'card';

const PLACES: { names: string[]; id: string; lon: number; lat: number; code?: string; label: string }[] = [
  { names: ['chang’an', "chang'an", 'changan', 'xian', 'xi’an'], id:'156', lon:108.94,lat:34.34,label:'Chang’an' },
  { names: ['dunhuang'], id:'156',lon:94.66,lat:40.14,label:'Dunhuang' },
  { names: ['kashgar'], id:'156',lon:75.99,lat:39.47,label:'Kashgar' },
  { names: ['samarkand','samarqand'], id:'860',lon:66.96,lat:39.65,label:'Samarkand' },
  { names: ['bukhara','buxoro'], id:'860',lon:64.42,lat:39.77,label:'Bukhara' },
  { names: ['merv'], id:'795',lon:62.19,lat:37.66,label:'Merv' },
  { names: ['baghdad'], id:'368',lon:44.37,lat:33.31,label:'Baghdad' },
  { names: ['constantinople','istanbul'], id:'792',lon:28.98,lat:41.01,label:'Constantinople' },
  { names: ['persia'], id:'364',lon:52.5,lat:32.4,label:'Persia' },
  { names: ['quanzhou'], id:'156',lon:118.68,lat:24.87,label:'Quanzhou' },
  { names: ['hormuz'], id:'364',lon:56.48,lat:27.06,label:'Hormuz' },
  { names: ['malacca'], id:'458',lon:102.25,lat:2.19,label:'Malacca' },
  { names: ['venice'], id:'380',lon:12.33,lat:45.44,label:'Venice' },
  { names: ["germany"], id: '276', lon: 13.4, lat: 52.5, code: 'DE', label: 'Germany' },
  { names: ["france"], id: '250', lon: 2.3, lat: 46.6, code: 'FR', label: 'France' },
  { names: ["united kingdom","britain"], id: '826', lon: -1.5, lat: 52.5, code: 'UK', label: 'Britain' },
  { names: ["austria"], id: '040', lon: 14.5, lat: 47.5, code: 'AT', label: 'Austria' },
  { names: ["russia"], id: '643', lon: 37.6, lat: 55.7, code: 'RU', label: 'Russia' },
  { names: ["italy"], id: '380', lon: 12.5, lat: 42.5, label: 'Italy' },
  { names: ["turkey","türkiye"], id: '792', lon: 35, lat: 39, code: 'OT', label: 'Türkiye' },
  { names: ["spain"], id: '724', lon: -3.7, lat: 40.4, label: 'Spain' },
  { names: ["poland"], id: '616', lon: 19.4, lat: 52.1, label: 'Poland' },
  { names: ["serbia"], id: '688', lon: 20.4, lat: 44.8, label: 'Serbia' },
  { names: ["greece"], id: '300', lon: 23.7, lat: 38.2, label: 'Greece' },
  { names: ["egypt"], id: '818', lon: 31.2, lat: 26.8, label: 'Egypt' },
  { names: ["china"], id: '156', lon: 104, lat: 35, label: 'China' },
  { names: ["japan"], id: '392', lon: 138, lat: 36, label: 'Japan' },
  { names: ["india"], id: '356', lon: 79, lat: 22, label: 'India' },
  { names: ["iran"], id: '364', lon: 53, lat: 32, label: 'Iran' },
  { names: ["mongolia"], id: '496', lon: 103, lat: 47, label: 'Mongolia' },
  { names: ["united states","usa"], id: '840', lon: -98, lat: 39, label: 'United States' },
  { names: ["mexico"], id: '484', lon: -102, lat: 23, label: 'Mexico' },
  { names: ["brazil"], id: '076', lon: -52, lat: -10, label: 'Brazil' },
  { names: ['uzbekistan'], id: '860', lon: 64, lat: 41, label: 'Uzbekistan' },
  { names: ['kazakhstan'], id: '398', lon: 68, lat: 48, label: 'Kazakhstan' },
  { names: ['ukraine'], id: '804', lon: 31, lat: 49, label: 'Ukraine' },
  { names: ['bosnia and herzegovina'], id: '070', lon: 18, lat: 44, label: 'Bosnia and Herzegovina' },
  { names: ['canada'], id: '124', lon: -106, lat: 56, label: 'Canada' },
  { names: ['australia'], id: '036', lon: 134, lat: -25, label: 'Australia' },
];


export function placesIn(text: string) {
  const lower = text.toLowerCase();
  return PLACES.filter(place => place.names.some(name =>
    new RegExp('(?:^|[^\\p{L}])' + name + '(?:$|[^\\p{L}])', 'u').test(lower)));
}

export function sceneRole(text: string): SceneRole {
  if (historicalMapIntent(text)) return 'map';
  if(placesIn(text).length>=2 && /\b(route|roads|caravan|journey|travel|sailing)\b/i.test(text)) return 'map';
  if (placesIn(text).length && /\b(border|borders|region|regions|territory|territories|geography|map|province|provinces|continent|continents|located|location|coast|coastline|neighboring|neighbouring)\b|chegara|hudud|xarita|mintaqa|границ|территор|географ|карт[аеуы]/iu.test(text)) return 'map';
  if (/\b(king|queen|emperor|empress|president|prime minister|ruler|monarch|leader|historian|portrait|general)\b|hukmdor|qirol|sulton|prezident|imperator|король|император|президент/iu.test(text)) return 'portrait';
  if (/\b(letter|document|manuscript|newspaper|photograph|portrait|diary|treaty)\b|hujjat|maktub|gazeta|документ|письмо/iu.test(text)) return 'polaroid';
  if (/\b(artifact|artefact|coin|statue|painting|object|monument)\b|haykal|tanga|артефакт|монумент/iu.test(text)) return 'card';
  return 'archive';
}

function focusFor(points: { lon: number; lat: number }[]): [number, number, number, number] {
  if (points.length < 1) return [-130, -40, 150, 65];
  const lons = points.map((p) => p.lon);
  const lats = points.map((p) => p.lat);
  const span = Math.max(18, Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats));
  const pad = span * 0.45;
  return [
    Math.max(-170, Math.min(...lons) - pad),
    Math.max(-55, Math.min(...lats) - pad),
    Math.min(180, Math.max(...lons) + pad),
    Math.min(75, Math.max(...lats) + pad),
  ];
}


export function themeFromScript(text: string, title: string): MapTheme {
  const lower=text.toLocaleLowerCase('en');
  const found = placesIn(text).sort((a,b)=>Math.min(...a.names.filter(n=>lower.includes(n)).map(n=>lower.indexOf(n)))-Math.min(...b.names.filter(n=>lower.includes(n)).map(n=>lower.indexOf(n))));
  const route = found.length>=2 && /\b(trade routes?|caravans?|journeys?|travel|merchants|silk roads?|sailing|sea routes?|overland)\b/i.test(text) && !/\b(battle|attack|army|invasion|frontline)\b/i.test(text);
  const year = text.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/)?.[0] ?? '';
  const blank: MapTheme = {
    ochre: [], terra: [], blood: [], flags: [],
    lineA: [], lineB: [], front: [],
    pin: [10, 48], markA: [10, 48], markB: [10, 48], labelA: [10, 48], labelB: [10, 48],
    lineALabel: '', lineBLabel: '', pinLabel: (year || title).slice(0, 28),
    lossA: '', lossB: '', treatyKicker: '', treatyTitle: title.slice(0, 32), treatyLine: '',
    focus: [-130, -40, 150, 65],
  };
  return {
    ...blank,
    locatorOnly: true,
    route,
    locations: found.map(({ id, label, lon, lat }) => ({ id, label, lon, lat })),
    ochre: found.map(({ id }) => id),
    focus: focusFor(found),
  };
}

