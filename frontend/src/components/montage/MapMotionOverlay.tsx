'use client';

import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { DocumentaryMapOverlay } from '@/lib/history-documentary';

function isValidGeoRoute(spec: DocumentaryMapOverlay): boolean {
  const b = spec.bounds;
  return Boolean(
    b &&
    Number.isFinite(b.west) && Number.isFinite(b.south) &&
    Number.isFinite(b.east) && Number.isFinite(b.north) &&
    b.east > b.west && b.north > b.south &&
    Array.isArray(spec.coordinates) && spec.coordinates.length >= 2 &&
    spec.coordinates.every(([lon, lat]) =>
      Number.isFinite(lon) && Number.isFinite(lat) &&
      lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90 &&
      lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north
    )
  );
}

function projectRoute(spec: DocumentaryMapOverlay): Array<{x: number; y: number}> {
  const bounds = spec.bounds!;
  return spec.coordinates!.map(([lon, lat]) => ({
    x: ((lon - bounds.west) / (bounds.east - bounds.west)) * 1000,
    y: ((bounds.north - lat) / (bounds.north - bounds.south)) * 562,
  }));
}

function svgPath(points: Array<{x: number; y: number}>): string {
  return points.map((point, index) => (index === 0 ? 'M ' : 'L ') + point.x.toFixed(2) + ' ' + point.y.toFixed(2)).join(' ');
}

function pathLength(points: Array<{x: number; y: number}>): number {
  return points.slice(1).reduce((total, point, index) => {
    const previous = points[index]!;
    return total + Math.hypot(point.x - previous.x, point.y - previous.y);
  }, 0);
}

export default function MapMotionOverlay({ spec }: { spec: DocumentaryMapOverlay }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = interpolate(frame, [0, fps * 1.45, fps * 2.4], [0, 0.84, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const geographic = isValidGeoRoute(spec);
  const points = geographic
    ? projectRoute(spec)
    : [
        { x: (spec.from?.x ?? 22) * 10, y: (spec.from?.y ?? 70) * 5.62 },
        { x: (spec.to?.x ?? 77) * 10, y: (spec.to?.y ?? 37) * 5.62 },
      ];
  const path = geographic
    ? svgPath(points)
    : (() => {
        const [start, end] = points;
        const curveX = (start!.x + end!.x) / 2;
        const curveY = Math.min(start!.y, end!.y) - 86;
        return 'M ' + start!.x + ' ' + start!.y + ' Q ' + curveX + ' ' + curveY + ' ' + end!.x + ' ' + end!.y;
      })();
  const routeLength = Math.max(1, pathLength(points) * (geographic ? 1 : 1.35));
  const start = points[0]!;
  const end = points[points.length - 1]!;
  const routeLabel = geographic ? spec.routeLabel : 'SCHEMATIC — NOT TO SCALE';

  return (
    <AbsoluteFill style={{ zIndex: 12, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(13,17,19,0.12), transparent 45%, rgba(13,17,19,0.08))' }} />
      <svg viewBox="0 0 1000 562" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <defs>
          <marker id="nurauto-history-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#e5bd57" />
          </marker>
        </defs>
        <path d={path} fill="none" stroke="rgba(229,189,87,0.24)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        <path d={path} fill="none" stroke="#e5bd57" strokeWidth="3.5" strokeDasharray={routeLength} strokeDashoffset={routeLength * (1 - progress)} strokeLinecap="round" strokeLinejoin="round" markerEnd="url(#nurauto-history-arrow)" />
        <circle cx={start.x} cy={start.y} r="13" fill="#a73538" stroke="#f4e8cf" strokeWidth="4" />
        <circle cx={end.x} cy={end.y} r="11" fill="#d8b45b" stroke="#161719" strokeWidth="4" />
        <circle cx={end.x} cy={end.y} r="20" fill="none" stroke="#e5bd57" strokeWidth="2" opacity={0.4 + 0.35 * Math.sin(frame / 7)} />
        <text x={start.x + 19} y={start.y + 6} fill="#fff8e8" fontFamily="Georgia, serif" fontSize="20" paintOrder="stroke" stroke="#101214" strokeWidth="5">{spec.from?.label ?? 'ORIGIN'}</text>
        <text x={end.x - 14} y={end.y - 24} textAnchor="end" fill="#fff8e8" fontFamily="Georgia, serif" fontSize="20" paintOrder="stroke" stroke="#101214" strokeWidth="5">{spec.to?.label ?? 'DESTINATION'}</text>
        <path d="M 34 80 H 966 M 34 480 H 966" stroke="rgba(232,216,178,0.22)" strokeDasharray="5 11" strokeWidth="1.5" />
      </svg>
      <div style={{ position: 'absolute', top: '6%', left: '5%', padding: '8px 15px', background: 'rgba(13,17,19,0.82)', color: '#e9d8ad', border: '1px solid rgba(201,173,89,0.65)', fontFamily: 'Georgia, serif', fontSize: 18, letterSpacing: 2 }}>{spec.title}</div>
      <div style={{ position: 'absolute', right: '5%', bottom: '7%', padding: '7px 12px', background: 'rgba(13,17,19,0.72)', color: '#f3e7c8', fontFamily: 'Georgia, serif', fontSize: 13, letterSpacing: 2 }}>{routeLabel}</div>
      {geographic && spec.sourceNote && <div style={{ position: 'absolute', left: '5%', bottom: '7%', padding: '5px 9px', background: 'rgba(13,17,19,0.72)', color: '#d8cfb9', fontFamily: 'Georgia, serif', fontSize: 11 }}>{spec.sourceNote}</div>}
    </AbsoluteFill>
  );
}
