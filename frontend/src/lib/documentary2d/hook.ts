/** One bounded clip request; it must be explicitly approved before using Pavo. */
export function hookPrompt(topic:string, script:string, history:boolean):string {
  const clean=(s:string,n:number)=>s.replace(/\s+/g,' ').trim().slice(0,n);
  return `16:9, 8 second moving cinematic 2D documentary animation, round-headed illustrated characters, ink outlines, layered richly lit set, smooth camera motion, no on-screen text, no watermark. ${history?'Historically plausible setting; do not add unverified details.':''} Topic: ${clean(topic,100)}. Narration opening: ${clean(script,260)}. Visually depict the narration, not an unrelated scene.`;
}
