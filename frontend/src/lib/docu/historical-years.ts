/** Snapshot years present at pinned historical-basemaps commit. No interpolation of unknown borders. */
export const HISTORY_DATA_COMMIT = '2bc211ee968eef5706857a171e68c199ae47c80f';
export const SNAPSHOT_YEARS = [-123000,-10000,-8000,-5000,-4000,-3000,-2000,-1500,-1000,-700,-500,-400,-323,-300,-200,-100,-1,100,200,300,400,500,600,700,800,900,1000,1100,1200,1279,1300,1400,1492,1500,1530,1600,1650,1700,1715,1783,1800,1815,1871,1872,1873,1878,1879,1880,1900,1914,1920,1930,1938,1945,1960,1994,2000,2010,2012] as const;
const available = new Set<number>(SNAPSHOT_YEARS);
export function snapshotYears(text: string): number[] {
  const found: number[] = [];
  const ranges = /\b(\d{1,6})\s*(BCE|BC|CE|AD|miloddan avvalgi|milodiy)\b|\b(1\d{3}|20[01]\d)\b/gi;
  for (const m of text.matchAll(ranges)) {
    const year = m[3] ? Number(m[3]) : Number(m[1]) * (/^(BC|BCE|miloddan avvalgi)$/i.test(m[2]!) ? -1 : 1);
    if (available.has(year) && !found.includes(year)) found.push(year);
  }
  return found.slice(0, 2);
}
export function snapshotName(year: number) {
  if (!available.has(year)) throw new Error('Unsupported historical snapshot');
  return 'world_' + (year < 0 ? 'bc' + -year : year) + '.geojson';
}
export function snapshotLabel(year: number) { return year < 0 ? -year + ' BCE' : year + ' CE'; }
export function historicalMapIntent(text: string) {
  return snapshotYears(text).length > 0 && /\b(border|borders|region|regions|territory|territories|geography|map|province|provinces|continent|continents|located|location|coast|coastline|neighboring|neighbouring|empire|kingdom)\b|chegara|hudud|xarita|mintaqa|saltanat|границ|территор|географ|карт[аеуы]/iu.test(text);
}
