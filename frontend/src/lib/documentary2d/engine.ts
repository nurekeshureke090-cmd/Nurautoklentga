/** Experimental code-drawn documentary renderer. No images or external assets. */
export type SceneKind = 'room' | 'city' | 'map' | 'ancient_city' | 'history_map' | 'palace';
export type DocumentaryMode = 'general' | 'history';
export type Pace = 'fast' | 'standard' | 'calm';
export interface Beat { text: string; start: number; end: number; scene: SceneKind }

/** Timings are proportional estimates, not word or speech alignment. */
export function historyTitle(topic: string): string {
  const subject = topic.trim().replace(/\s+/g, ' ').replace(/^the history of(?:\s+|$)/i, '').trim();
  return subject ? `The History of ${subject}` : '';
}

export function planBeats(script: string, duration: number, pace: Pace, mode: DocumentaryMode = 'general'): Beat[] {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 300) throw new Error('Ovoz 5 daqiqadan oshmasligi va bo‘sh bo‘lmasligi kerak.');
  const words = script.trim().split(/\s+/u).filter(Boolean);
  if (!words.length) throw new Error('Ssenariy kiriting.');
  if (words.length > 1500) throw new Error('Ssenariy juda uzun.');
  const seconds = pace === 'fast' ? 2.7 : pace === 'calm' ? 4.5 : 3;
  const count = Math.min(words.length, Math.max(1, Math.round(duration / seconds)));
  const beats: Beat[] = [];
  const kinds: SceneKind[] = mode === 'history' ? ['ancient_city', 'history_map', 'palace'] : ['room', 'city', 'map'];
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * words.length / count), to = Math.floor((i + 1) * words.length / count);
    beats.push({ text: words.slice(from, to).join(' '), start: duration * i / count, end: duration * (i + 1) / count, scene: kinds[i % kinds.length]! });
  }
  return beats;
}

export function beatAt(beats: Beat[], time: number): Beat | undefined {
  return beats.find(b => time >= b.start && time < b.end) ?? beats[beats.length - 1];
}

/** All motion is a deterministic function of time and works identically in preview and export. */
export function drawFrame(ctx: CanvasRenderingContext2D, beats: Beat[], time: number, width: number, height: number, title = ''): void {
  const beat = beatAt(beats, time); if (!beat) return;
  const local = Math.max(0, time - beat.start), p = Math.min(1, local / Math.max(.01, beat.end - beat.start));
  ctx.save(); ctx.scale(width / 1280, height / 720);
  const zoom = 1.02 + p * .06; ctx.translate(640, 360); ctx.scale(zoom, zoom); ctx.translate(-640, -360);
  const ink = '#171c20'; const historical = ['ancient_city', 'history_map', 'palace'].includes(beat.scene); ctx.fillStyle = beat.scene === 'city' ? '#354b58' : beat.scene === 'map' ? '#576e70' : beat.scene === 'ancient_city' ? '#8a9993' : historical ? '#79684f' : '#756e5d'; ctx.fillRect(-100, -100, 1480, 920);
  if (beat.scene === 'room') {
    ctx.strokeStyle = '#625e51'; ctx.lineWidth = 3;
    for (let x = 0; x < 1400; x += 150) ctx.strokeRect(x, 0, 150, 470);
    ctx.fillStyle = '#b0aa90'; ctx.fillRect(870, 90, 210, 230); ctx.fillStyle = '#617d87'; ctx.fillRect(885, 105, 180, 200);
    ctx.fillStyle = '#9daa8e'; ctx.fillRect(170, 120, 230, 135); ctx.fillStyle = '#5a685e'; ctx.fillRect(180, 130, 210, 115);
    ctx.fillStyle = '#69513c'; ctx.fillRect(810, 370, 350, 28); ctx.fillRect(835, 395, 20, 100); ctx.fillRect(1110, 395, 20, 100);
  } else if (beat.scene === 'city') {
    for (let x = 20, i = 0; x < 1280; x += 170, i++) { const top = 170 + (i % 3) * 50; ctx.fillStyle = i % 2 ? '#667477' : '#53676c'; ctx.fillRect(x, top, 135, 360 - top); ctx.fillStyle = '#d1bb83'; for (let y = top + 25; y < 340; y += 45) for (let wx = x + 20; wx < x + 125; wx += 36) ctx.fillRect(wx, y, 16, 20); }
  } else if (beat.scene === 'ancient_city') {
    // Generic historical illustration, not a reconstruction of a specific place.
    ctx.fillStyle = '#c1b09a'; ctx.beginPath(); ctx.moveTo(0,340);ctx.lineTo(200,165);ctx.lineTo(390,340);ctx.lineTo(610,160);ctx.lineTo(880,340);ctx.lineTo(1100,170);ctx.lineTo(1280,340);ctx.fill();
    ctx.fillStyle='#b2a48b';ctx.fillRect(140,260,1000,210);ctx.fillStyle='#665b4c';ctx.beginPath();ctx.moveTo(105,260);ctx.lineTo(640,105);ctx.lineTo(1175,260);ctx.closePath();ctx.fill();
    ctx.fillStyle='#d2c5aa'; for(let x=190;x<1100;x+=160){ctx.fillRect(x,260,48,210);ctx.fillRect(x-12,250,72,15);ctx.fillRect(x-12,450,72,20);}
    ctx.fillStyle='#56483a';ctx.fillRect(540,300,200,170);
  } else if (beat.scene === 'palace') {
    ctx.fillStyle='#66513f';ctx.fillRect(0,0,1280,470);ctx.strokeStyle='#8c755b';ctx.lineWidth=4;for(let x=0;x<1280;x+=160)ctx.strokeRect(x,0,160,470);
    ctx.fillStyle='#873f3a';ctx.fillRect(160,65,140,280);ctx.fillRect(980,65,140,280);ctx.fillStyle='#d9bf85';ctx.fillRect(150,60,160,18);ctx.fillRect(970,60,160,18);
    ctx.fillStyle='#47382f';ctx.fillRect(850,200,170,270);ctx.fillStyle='#aa8a58';ctx.fillRect(865,215,140,170);ctx.fillRect(835,385,200,32);
  } else {
    ctx.fillStyle = '#c7b998'; ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(130,120); ctx.lineTo(370,90); ctx.lineTo(530,170); ctx.lineTo(620,130); ctx.lineTo(820,185); ctx.lineTo(1100,130); ctx.lineTo(1130,330); ctx.lineTo(950,410); ctx.lineTo(740,350); ctx.lineTo(560,420); ctx.lineTo(360,360); ctx.lineTo(170,410); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f0e8d4'; ctx.lineWidth = 7; ctx.setLineDash([12, 12]); ctx.beginPath(); ctx.moveTo(300, 260); ctx.lineTo(300 + 500 * Math.min(1, local), 260 - 40 * Math.min(1, local)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = '#514b42'; ctx.fillRect(-100, 470, 1480, 350); ctx.strokeStyle = '#635b4d'; ctx.lineWidth = 3; for (let y=500; y<800; y+=45) {ctx.beginPath();ctx.moveTo(-100,y);ctx.lineTo(1380,y);ctx.stroke();}
  // The same rig is redrawn each frame; arms and eyes move, rather than panning a still image.
  ctx.save(); ctx.translate(590, 355 + Math.sin(time * 2) * 2); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath();ctx.ellipse(0,218,95,18,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=8;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-25,135);ctx.lineTo(-38,210);ctx.moveTo(25,135);ctx.lineTo(38,210);ctx.stroke();
  ctx.fillStyle='#35535b';ctx.beginPath();ctx.ellipse(0,73,64,76,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#d8d3bc';ctx.fillRect(-5,15,10,105);
  ctx.beginPath();ctx.moveTo(-60,45);ctx.lineTo(-100,110+Math.sin(time*3)*8);ctx.moveTo(60,45);ctx.lineTo(100,78+Math.sin(time*3)*12);ctx.stroke();
  ctx.fillStyle='#d3a87e';ctx.beginPath();ctx.arc(0,-40,66,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=ink;ctx.beginPath();ctx.arc(-22,-48,5,0,Math.PI*2);ctx.arc(22,-48,5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(-13,-17);ctx.lineTo(13,-17);ctx.stroke();
  ctx.fillStyle='#392c27';ctx.beginPath();ctx.arc(0,-52,66,Math.PI,Math.PI*2);ctx.fill();ctx.restore();
  const vignette=ctx.createRadialGradient(640,350,220,640,350,820);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.45)');ctx.fillStyle=vignette;ctx.fillRect(-100,-100,1480,920);
  ctx.restore();
  drawOpeningTitle(ctx, time, width, height, title);
}

/** The user-provided topic is a title, not evidence of the place depicted. */
export function drawOpeningTitle(ctx: CanvasRenderingContext2D, time:number, width:number, height:number, title:string):void {
  if (!title || time >= 2) return;
  ctx.save();ctx.scale(width / 1280, height / 720);ctx.fillStyle='rgba(12,16,20,.76)';ctx.fillRect(0,45,1280,110);
  ctx.font='bold 52px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f3ead2';ctx.fillText(title,640,100,1120);ctx.restore();
}
