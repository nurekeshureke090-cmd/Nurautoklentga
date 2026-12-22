import { useCurrentFrame, useVideoConfig } from 'remotion';
import { stickPose, type StickSelection } from '@/lib/studio-effects';

/** A separate vector puppet, not an animation of the people painted into the image. */
export default function StickFigure({ selection }: { selection: StickSelection }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pose = stickPose(selection.action, frame / fps);
  return <svg viewBox="0 0 220 300" aria-label="Harakatlanuvchi stickman" style={{ position: 'absolute', bottom: '2%', width: '22%', height: 'auto', ...(selection.side === 'left' ? { left: '4%' } : { right: '4%' }), pointerEvents: 'none', filter: 'drop-shadow(0 3px 3px rgba(0,0,0,.35))' }}>
    <g transform={`translate(0 ${pose.bob})`} stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      <g transform={`rotate(${pose.leg} 110 206)`}><path d="M110 206 L77 267 L60 278" fill="none"/></g>
      <g transform={`rotate(${-pose.leg} 110 206)`}><path d="M110 206 L145 267 L162 278" fill="none"/></g>
      <path d="M79 144 Q110 128 140 144 L133 210 L86 210 Z" fill="#31597a"/>
      <path d="M91 145 L110 173 L129 145" fill="#f7f2de" strokeWidth="4"/>
      <path d="M82 151 Q63 168 53 190" fill="none"/>
      <circle cx="52" cy="191" r="6" fill="#f7e5c0" strokeWidth="4"/>
      <g transform={`rotate(${pose.arm} 138 151)`}>
        <path d="M138 151 Q151 172 153 193" fill="none"/>
        <circle cx="153" cy="193" r="6" fill="#f7e5c0" strokeWidth="4"/>
        {selection.action === 'toast' && <g strokeWidth="3"><path d="M144 198 L162 198 L159 214 Q153 220 147 214 Z" fill="#df6666"/><path d="M153 218 L153 226 M146 227 L160 227" fill="none"/></g>}
      </g>
      <circle cx="110" cy="86" r="58" fill="#f7e5c0"/>
      <path d="M82 77 Q90 69 98 77 M120 77 Q128 69 136 77" fill="none" strokeWidth="4"/>
      <circle cx="91" cy="91" r="3" fill="#161616" stroke="none"/><circle cx="128" cy="91" r="3" fill="#161616" stroke="none"/>
      <path d="M96 112 Q110 123 124 112" fill="none" strokeWidth="4"/>
    </g>
  </svg>;
}
