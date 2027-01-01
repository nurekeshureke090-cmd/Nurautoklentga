type C=CanvasRenderingContext2D
export function face(c:C,t:number,fear:number,look:boolean,speech:number,warm:boolean){
 const path=(d:string,col:string|CanvasGradient,width=0,edge='#261b29')=>{
 const p=new Path2D(d);c.fillStyle=col;c.fill(p);if(width){c.lineWidth=width;c.strokeStyle=edge;c.stroke(p)}}
 const stroke=(d:string,col:string,width=.6)=>{c.lineWidth=width;c.strokeStyle=col;c.stroke(new Path2D(d))}
 const dot=(x:number,y:number,r:number,col:string)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 const wash=(a:string,b:string,d:string)=>{const g=c.createLinearGradient(-25,0,25,0);g.addColorStop(0,a);g.addColorStop(.65,b);g.addColorStop(1,d);return g}
 const rim=warm?'#e7a368':'#accde0',hair=wash('#121323','#302937','#171620')
 const tension=fear*(.72+.28*Math.sin(1.6*t)),gaze=(look?1.6:.15)+.88*Math.tanh(8*Math.sin(t*1.8+.4))
 const blink=Math.max(0,1-Math.abs(((t+1.21)%4.27)-2.1)/.115)
 path('M-28 31 Q-39 18 -34 -7 C-34 -60 26 -61 30 -20 Q37 -2 29 12 Q28 21 36 29 Q24 32 18 20 L21 27 Q-4 17 -20 26 L-24 18Z',hair,1)
 path('M-23 -15 C-21 -40 20 -44 24 -20 Q27 -9 24 4 C21 15 15 23 8 23 Q-4 23 -16 10 Q-23 6 -23 -15Z',wash('#72576a','#c69788','#926667'),.8)
 path('M-21 -17 Q-17 1 -10 9 Q2 22 14 20 Q8 28 -10 16 L-20 6Z','#402b403c')
 path('M-18 -5 C-29 -15 -28 4 -20 5 Q-15 5 -18 -5','#a77771',.65)
 stroke('M-23 0 Q-24 -7 -20 -4 L-21 1','#65414a');dot(-20,5,1.3,'#ceab72')
 path('M-32 21 Q-36 -1 -31 -20 C-23 -49 6 -52 22 -36 Q31 -28 28 -10 Q16 -16 7 -29 Q0 -21 -12 -18 Q-20 -11 -18 4 Q-19 22 -32 28 Q-24 14 -26 -3Z',hair,.9)
 for(let j=0;j<7;j++){
 stroke(`M${-30+j} ${7-j*3} Q${-31+j} ${-26-j} ${3+j} ${-36-j*.35}`,j%2?'#47404c':'#171926',.46)
 stroke(`M${6+j} -37 Q${13+j} -24 ${26+j*.4} ${-11-j*1.7}`,'#50404b',.4)}
 stroke('M-32 4 C-38 -31 -12 -49 9 -42',rim,1)
 stroke('M-23 22 Q-13 2 -16 -16 M-30 26 Q-21 18 -21 2','#594250')
 for(const x of [-4.2,14.8]){
 c.save();c.translate(x,-6);c.scale(x>0?.83:1,1)
 stroke(`M-8 -7 Q-2 ${-13-tension*3} 6 ${-8-tension*3}`,'#33232c',1.65)
 stroke('M-8 -3 Q-2 -10 6 -4','#83545a',.7)
 c.save();c.scale(1,Math.max(.035,(1-blink)*(.86+tension*.3)))
 const d='M-7 0 Q-2 -8 7 -.3 Q1 5 -7 0Z'
 path(d,'#e4d6ce',.53);c.clip(new Path2D(d))
 dot(gaze,-.55,3.55,'#382735');dot(gaze,-.2,2.85,'#77544a');dot(gaze,-.65,2.2,'#12121d')
 dot(gaze-1,-1.8,.85,'#fff5db');dot(gaze+1,.2,.38,'#c3cfde');c.restore()
 stroke(`M-8 -.5 Q-2 ${-8*(1-blink)} 7 -.3`,'#211922',1)
 stroke('M-6 2 Q-1 5 4 2.8','#865661',.48);c.restore()
 }
 stroke('M7 -7 Q7 -2 10 2 L8 3 M5 3 Q6 4 7 3.5','#70444a',.8)
 stroke('M6 -4 L6 1','#deaf99',.68)
 c.save();c.translate(7,10);c.scale(1-.23*speech,1)
 path('M-6 0 Q-2 -2.2 0 -1 Q2 -2 6 0 Q0 4 -6 0','#994e59',.45)
 path(`M-5 0 Q0 ${-speech*2} 5 0 Q0 ${speech*9} -5 0`,'#372334',.53)
 stroke(`M-3 ${1.2+speech*4} q3 1 6 0`,'#dc958e',.65);c.restore()
 stroke('M24 -12 Q26 6 16 17',rim,.7)
}
export function hand(c:C,x:number,y:number,rotation:number,scale:number,grip=false){
 c.save();c.translate(x,y);c.rotate(rotation);c.scale(scale,scale)
 const p=(d:string)=>{const path=new Path2D(d);c.fillStyle='#bb897e';c.fill(path);c.strokeStyle='#4d3843';c.lineWidth=.6;c.stroke(path)}
 p('M-5 -3 L5 -3 Q9 3 6 9 Q1 13 -6 9 L-7 3Z')
 for(let i=0;i<4;i++){
 c.save();c.translate(-5+i*3.3,7);c.rotate((1.5-i)*.115);const l=grip?4:[8,11,10,8][i]!
 p(`M-1.8 0 L-1.5 ${l*.55} Q-1 ${l+2} 1.4 ${l} L1.65 0`)
 c.restore()}
 p(grip?'M6 1 Q12 6 4 10 Q1 10 4 7 L3 4':'M5 0 Q9 1 12 8 Q11 11 7 7 L4 6');c.restore()
}
