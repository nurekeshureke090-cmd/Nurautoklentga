import { useMemo } from "react";
import { geoMercator, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import { BLOOD, OCHRE, OLIVE, PAPER, SEA, TERRA } from "@/lib/docu/palette";
import type { MapPhase } from "@/lib/docu/beats";
import type { MapTheme } from "@/lib/docu/films";
import { snapshotLabel } from "@/lib/docu/historical-years";

const W = 960;
const H = 540;

type Country = { id: string; d: string; cx: number; cy: number };

function region(box: [number, number, number, number]): GeoPermissibleObjects {
  const [w, s, e, n] = box;
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [[[w, s], [w, n], [e, n], [e, s], [w, s]]] },
  };
}

function q(n: number) {
  return Math.round(n * 10) / 10;
}

function quantizePath(d: string) {
  return d.replace(/-?\d+\.?\d*(?:e[-+]?\d+)?/gi, (n) => String(q(Number(n))));
}

function buildBase(box: [number, number, number, number] = [-11, 35, 34, 62]) {
  const fc = feature(
    world as unknown as Parameters<typeof feature>[0],
    world.objects.countries as unknown as Parameters<typeof feature>[1],
  );
  const projection = geoMercator().fitExtent(
    [
      [18, 16],
      [W - 18, H - 22],
    ],
    region(box),
  );
  const path = geoPath(projection);
  const features = "features" in fc ? fc.features : [];
  const countries: Country[] = [];
  for (const f of features) {
    const raw = String((f as { id?: string | number }).id ?? "");
    if (!raw) continue;
    const id = raw.padStart(3, "0");
    const d = path(f as GeoPermissibleObjects);
    if (!d || !id) continue;
    const [cx, cy] = path.centroid(f as GeoPermissibleObjects);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
    if (cx < -40 || cx > W + 40 || cy < -40 || cy > H + 40) continue;
    countries.push({ id, d: quantizePath(d), cx: q(cx), cy: q(cy) });
  }
  const project = (lon: number, lat: number): [number, number] => {
    const p = projection([lon, lat]) ?? [0, 0];
    return [q(p[0]!), q(p[1]!)];
  };
  const line = (coords: [number, number][]) =>
    coords.map((c, i) => `${i === 0 ? "M" : "L"}${project(c[0], c[1]).join(" ")}`).join(" ");
  return { countries, project, line };
}

const layouts = new Map<string, ReturnType<typeof buildBase>>();

function geoFor(box: [number, number, number, number]) {
  const key = box.join(",");
  const hit = layouts.get(key);
  if (hit) return hit;
  const made = buildBase(box);
  layouts.set(key, made);
  return made;
}

function tone(id: string, theme: MapTheme) {
  if (theme.ochre.includes(id)) return { fill: OCHRE, delay: 0.05 };
  if (theme.terra.includes(id)) return { fill: TERRA, delay: 0.28 };
  if (theme.blood.includes(id)) return { fill: BLOOD, delay: 0.48 };
  return { fill: OLIVE, delay: 0.62 };
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function MiniFlag({ code }: { code: string }) {
  if (code === "DE") {
    return (
      <g>
        <rect width="18" height="4" fill="#141414" />
        <rect y="4" width="18" height="4" fill={OCHRE} />
        <rect y="8" width="18" height="4" fill={BLOOD} />
      </g>
    );
  }
  if (code === "FR") {
    return (
      <g>
        <rect width="6" height="12" fill="#1e3a6e" />
        <rect x="6" width="6" height="12" fill={PAPER} />
        <rect x="12" width="6" height="12" fill="#8c2f2f" />
      </g>
    );
  }
  if (code === "UK") {
    return (
      <g>
        <rect width="18" height="12" fill="#1c3f73" />
        <rect x="7" width="4" height="12" fill={PAPER} />
        <rect y="4" width="18" height="4" fill={PAPER} />
        <rect x="8" width="2" height="12" fill="#8c2f2f" />
        <rect y="5" width="18" height="2" fill="#8c2f2f" />
      </g>
    );
  }
  if (code === "AT") {
    return (
      <g>
        <rect width="18" height="4" fill={BLOOD} />
        <rect y="4" width="18" height="4" fill={PAPER} />
        <rect y="8" width="18" height="4" fill={BLOOD} />
      </g>
    );
  }
  if (code === "VA") {
    return (
      <g>
        <rect width="9" height="12" fill={OCHRE} />
        <rect x="9" width="9" height="12" fill={PAPER} />
      </g>
    );
  }
  if (code === "BY") {
    return (
      <g>
        <rect width="18" height="12" fill="#3a2758" />
        <rect x="8" width="2" height="12" fill={OCHRE} />
        <rect y="5" width="18" height="2" fill={OCHRE} />
      </g>
    );
  }
  if (code === "OT") {
    return (
      <g>
        <rect width="18" height="12" fill={BLOOD} />
        <circle cx="8" cy="6" r="3.2" fill={PAPER} />
        <circle cx="9.2" cy="6" r="2.4" fill={BLOOD} />
      </g>
    );
  }
  return (
    <g>
      <rect width="18" height="4" fill={PAPER} />
      <rect y="4" width="18" height="4" fill="#2a4f86" />
      <rect y="8" width="18" height="4" fill={BLOOD} />
    </g>
  );
}

export function HistoryMap({ phase, t, theme }: { phase: MapPhase; t: number; theme: MapTheme }) {
  const fillT = phase === "fill" ? t : 1;
  const painted = fillT > 0.96;
  const scrollIn = phase === "scroll" ? clamp01(t * 1.4) : 0;
  const arrows = phase === "fill" ? clamp01((t - 0.42) / 0.5) : phase === "arrows" || phase === "front" || phase === "pin" || phase === "losses" ? (phase === "arrows" ? t : 1) : 0;
  const frontT = phase === "front" ? t : phase === "pin" || phase === "losses" ? 1 : 0;
  const pinT = phase === "pin" || phase === "losses" ? (phase === "pin" ? t : 1) : phase === "fill" ? clamp01((t - 0.55) / 0.3) : 0;
  const lossT = phase === "losses" ? t : 0;

  const drawn = useMemo(() => {
    const geo = geoFor(theme.focus ?? [-11, 35, 34, 62]);
    const lineA = geo.line(theme.lineA);
    const lineB = geo.line(theme.lineB);
    const front = geo.line(theme.front);
    const pin = geo.project(theme.pin[0], theme.pin[1]);
    const markA = geo.project(theme.markA[0], theme.markA[1]);
    const markB = geo.project(theme.markB[0], theme.markB[1]);
    const labelA = geo.project(theme.labelA[0], theme.labelA[1]);
    const labelB = geo.project(theme.labelB[0], theme.labelB[1]);
    const soldiers = theme.front.map(([lon, lat]) => geo.project(lon, lat));
    const flags = theme.flags
      .map((f) => {
        const c = geo.countries.find((x) => x.id === f.id.padStart(3, "0"));
        return c ? { ...f, x: c.cx, y: c.cy } : null;
      })
      .filter((x): x is { id: string; code: string; x: number; y: number } => !!x);
    const locations = (theme.locations ?? []).map(place => ({ ...place, point: geo.project(place.lon, place.lat) }));
    return { locations, countries: geo.countries, lineA, lineB, front, pin, markA, markB, labelA, labelB, soldiers, flags };
  }, [theme]);

  if (theme.historicalLayers?.length && !theme.route) {
    const layers = theme.historicalLayers;
    const progress = clamp01(t);
    const mix = layers.length > 1 ? clamp01((progress - 0.44) / 0.18) : 0;
    const zoom = 1.02 + progress * 0.10;
    const colors = ['#8e9278', '#a29b7b', '#a8a28b', '#828e83', '#a59a87', '#8e8480'];
    const color = (group: string) => colors[Array.from(group).reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 0) % colors.length];
    const current = layers[mix >= 0.5 ? 1 : 0]!;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%', display: 'block', overflow: 'hidden' }} role="img" aria-label="Historical boundary snapshots">
        <rect width={W} height={H} fill="#536b79" />
        <g transform={`translate(${W/2} ${H/2}) scale(${zoom}) translate(${-W/2} ${-H/2})`}>
          {layers.slice(0,2).map((layer, i) => <g key={layer.year} opacity={i === 0 ? 1 - mix : mix}>
            {layer.shapes.map(shape => <path key={shape.key} d={shape.d} fill={shape.highlighted ? '#d6ba79' : color(shape.group)} fillOpacity={shape.approximate ? 0.68 : 0.94} stroke="#3a433c" strokeWidth={shape.approximate ? 0.7 : 0.95} strokeDasharray={shape.approximate ? '3 2' : undefined} />)}
            {layer.shapes.filter(shape => shape.highlighted || shape.area > 650).sort((a,b) => Number(b.highlighted)-Number(a.highlighted) || b.area-a.area).slice(0,13).map(shape =>
              <text key={shape.key} x={Math.max(65, Math.min(W-65,shape.x))} y={Math.max(32,Math.min(H-75,shape.y))} textAnchor="middle" fontFamily="Georgia, serif" fontSize={shape.highlighted ? 17 : 12} fill="#f9eddb" stroke="#303936" strokeWidth="2.6" paintOrder="stroke">{shape.name}</text>)}
          </g>)}
        </g>
        <g transform={`translate(${W/2 - 66} ${H-77})`}>
          <rect width="132" height="36" rx="2" fill="#f2e9d8" />
          <text x="66" y="24" textAnchor="middle" fill="#292821" fontFamily="Georgia, serif" fontSize="21">{snapshotLabel(current.year)}</text>
        </g>
        <rect x="0" y={H-26} width={W} height="26" fill="#25323c" fillOpacity="0.96" />
        <text x="14" y={H-9} fill="#f4eee3" fontSize="12" fontFamily="sans-serif">Historical Basemaps · A. Ourednik &amp; contributors · GPL-3.0 · approximate boundaries</text>
      </svg>
    );
  }

  // A separate neutral locator treatment for automatic narration-driven maps.
  if (theme.locatorOnly) {
    const progress = clamp01(t);
    const zoom = 1.01 + progress * 0.08;
    const routePoints=drawn.locations.map(p=>p.point);
    const routePath=routePoints.map((point,i)=>(i?"L":"M")+point.join(" ")).join(" ");
    const routeT=clamp01((progress-.08)/.82);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%', display: 'block', overflow: 'hidden' }} role="img" aria-label="Modern geographic locator">
        <defs><radialGradient id="locator-vignette"><stop offset="60%" stopColor="#000" stopOpacity="0" /><stop offset="100%" stopColor="#0a1117" stopOpacity="0.32" /></radialGradient></defs>
        <rect width={W} height={H} fill="#385461" />
        <g transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}>
          {drawn.countries.map(c => <path key={c.id} d={c.d} fill={theme.ochre.includes(c.id) ? '#c7ad70' : '#777b63'} fillOpacity={theme.ochre.includes(c.id) ? 0.35 + 0.65 * clamp01(progress * 3) : 0.85} stroke="#343a35" strokeWidth="0.8" />)}
          {theme.route&&routePoints.length>1&&<g fill="none" strokeLinecap="round" strokeLinejoin="round">
             <path d={routePath} stroke="#253139" strokeWidth="7" opacity=".65"/>
             <path d={routePath} stroke="#e9c463" strokeWidth="3.8" pathLength="1" strokeDasharray="1" strokeDashoffset={1-routeT}/>
          </g>}
          {drawn.locations.map((place, i) => {
            const reveal=clamp01((progress-Math.min(i*.10,.62))*7),x=place.point[0],y=place.point[1];
            return <g key={place.label+'-'+i} opacity={reveal}>
              <circle cx={x} cy={y} r={8+Math.sin(progress*18+i)*2} fill="none" stroke="#e7bd65" strokeWidth="1.2" opacity=".55"/>
              <circle cx={x} cy={y} r="4.2" fill="#a33e35" stroke="#f5d78d" strokeWidth="1.5"/>
              <text x={Math.max(65,Math.min(W-65,x))} y={Math.max(30,Math.min(H-65,y+(i%2?24:-13)))} textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="17" fill="#fff4d6" stroke="#22343c" strokeWidth="3" paintOrder="stroke">{place.label}</text>
            </g>
          })}
        </g>
        <rect width={W} height={H} fill="url(#locator-vignette)" pointerEvents="none" />
        <rect x="20" y="18" width="230" height="30" rx="2" fill="#1f3038" opacity=".9"/>
        <text x="32" y="38" fill="#f9e0a1" fontSize="15" fontFamily="Georgia, serif" letterSpacing="1.2">{theme.route?'TRADE NETWORK':'GEOGRAPHIC CONTEXT'}</text>
        <rect x="0" y={H - 24} width={W} height="24" fill="#25323c" fillOpacity="0.94" />
        <text x="14" y={H - 8} fill="#f4eee3" fontSize="12" fontFamily="sans-serif">{theme.route?"Illustrative trade connections · Natural Earth modern reference geography":"Natural Earth · modern locator, not historical borders"}</text>
      </svg>
    );
  }

  const pinW = Math.max(108, theme.pinLabel.length * 7.2);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%', display: 'block' }} role="img" aria-label={theme.treatyTitle}>
      <rect width={W} height={H} fill={SEA} />
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9 5 L 0 8.8 Z" fill={OCHRE} />
        </marker>
      </defs>
      {drawn.countries.map((c) => {
        const paint = tone(c.id, theme);
        const reveal = painted ? 1 : clamp01((fillT - paint.delay) / 0.2);
        return (
          <path
            key={c.id}
            d={c.d}
            fill={paint.fill}
            fillOpacity={0.18 + reveal * 0.82}
            stroke="#1a140f"
            strokeWidth={0.6}
          />
        );
      })}
      {drawn.flags.map((f) => (
        <g key={f.id} transform={`translate(${f.x - 9} ${f.y - 22})`} opacity={painted ? 0.95 : clamp01(t * 1.3)}>
          <MiniFlag code={f.code} />
        </g>
      ))}
      <path
        d={drawn.lineA}
        fill="none"
        stroke={OCHRE}
        strokeWidth={2.4}
        markerEnd="url(#arrow)"
        strokeDasharray="420"
        strokeDashoffset={420 * (1 - arrows)}
        opacity={arrows > 0 ? 1 : 0}
      />
      <path
        d={drawn.lineB}
        fill="none"
        stroke={BLOOD}
        strokeWidth={2.2}
        markerEnd="url(#arrow)"
        strokeDasharray="280"
        strokeDashoffset={280 * (1 - arrows)}
        opacity={arrows > 0 ? 1 : 0}
      />
      {arrows > 0.35 && (
        <g fontFamily="Libre Baskerville, serif" fill={PAPER}>
          <text x={drawn.labelA[0]} y={drawn.labelA[1]} fontSize="13">
            {theme.lineALabel}
          </text>
          <text x={drawn.labelB[0]} y={drawn.labelB[1]} fontSize="13" fill="#e7c2b4">
            {theme.lineBLabel}
          </text>
        </g>
      )}
      <path
        d={drawn.front}
        fill="none"
        stroke={OCHRE}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="520"
        strokeDashoffset={520 * (1 - frontT)}
        opacity={frontT > 0 ? 0.95 : 0}
      />
      {frontT > 0.4 &&
        drawn.soldiers.map((p, i) => (
          <g key={i} transform={`translate(${p[0]} ${p[1]})`} opacity={frontT}>
            <circle cy="-7" r="2.4" fill={PAPER} />
            <path d="M-2.4 -4.5 h4.8 l1.2 8 h-7.2 z" fill={PAPER} />
          </g>
        ))}
      <g transform={`translate(${drawn.pin[0]} ${drawn.pin[1]})`} opacity={pinT}>
        <path d="M0 0 l-7 -16 a8 8 0 1 1 14 0 z" fill={BLOOD} />
        <circle cy="-16" r="3" fill={PAPER} />
        <g transform="translate(12 -28)" opacity={clamp01((pinT - 0.35) / 0.4)}>
          <rect width={pinW} height="22" rx="2" fill={PAPER} />
          <text x="8" y="15" fontFamily="Libre Baskerville, serif" fontSize="12" fill="#1a140f">
            {theme.pinLabel}
          </text>
        </g>
      </g>
      <g opacity={scrollIn} transform={`translate(78 78) scale(${0.92 + scrollIn * 0.08})`}>
        <rect width="280" height="92" rx="4" fill="#d7c4a2" stroke="#8a7048" />
        <text x="18" y="28" fontFamily="Libre Baskerville, serif" fontSize="11" fill="#5c4630" letterSpacing="1.5">
          {theme.treatyKicker}
        </text>
        <text x="18" y="54" fontFamily="Libre Baskerville, serif" fontSize="20" fill="#2a2118">
          {theme.treatyTitle}
        </text>
        <text x="18" y="74" fontFamily="Libre Baskerville, serif" fontSize="12" fill="#5c4630">
          {theme.treatyLine}
        </text>
      </g>
      <g opacity={lossT} fontFamily="Libre Baskerville, serif" fill={PAPER}>
        <text x={drawn.markA[0] - 10} y={drawn.markA[1] - 16} fontSize="15">
          {theme.lossA}
        </text>
        <text x={drawn.markB[0] - 20} y={drawn.markB[1] + 28} fontSize="15">
          {theme.lossB}
        </text>
      </g>
      <text x="16" y={H - 12} fill="#9aa7b0" fontSize="10" fontFamily="Source Sans 3, sans-serif">
        Natural Earth · world-atlas
      </text>
    </svg>
  );
}

