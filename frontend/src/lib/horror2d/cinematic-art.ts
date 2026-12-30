/** Original commissioned environment atlas, self-hosted, no network service during rendering. */
import type {Ctx} from './draw';
import type {HorrorLocation,HorrorAction} from './types';
type Atlas='exteriors'|'interiors'|'domestic'|'detail'|'public'|'other';
type Tile=readonly [Atlas,number];
const locations:Partial<Record<HorrorLocation,Tile>>={
 road:['exteriors',0],forest:['exteriors',1],station:['exteriors',2],street:['exteriors',3],
 office:['interiors',0],hallway:['interiors',1],basement:['interiors',2],stairs:['interiors',3],
 cabin:['domestic',0],living_room:['other',3],bedroom:['domestic',1],kitchen:['domestic',2],train:['domestic',3],
 vehicle:['detail',2],hospital:['public',0],school:['public',1],shop:['public',2],cemetery:['public',3],attic:['other',0],courtyard:['other',1],lake:['other',2],
};
const details:Partial<Record<HorrorAction,Tile>>={radio:['detail',1],drive:['detail',2],window:['detail',3]};
const atlases=new Map<Atlas,HTMLImageElement>();
export const artRevision=()=>atlases.size;
const pending=new Map<Atlas,Promise<void>>();
export function preloadCinematicArt():Promise<void>{
 if(typeof Image==='undefined')return Promise.resolve();
 return Promise.all((['exteriors','interiors','domestic','detail','public','other'] as Atlas[]).map(key=>{
   if(atlases.has(key))return Promise.resolve();
   if(pending.has(key))return pending.get(key)!;
   const request=new Promise<void>(resolve=>{const img=new Image();img.onload=()=>{atlases.set(key,img);resolve();};img.onerror=()=>resolve();img.src='/horror-art/'+key+'.webp';});
   pending.set(key,request);return request;
 })).then(()=>undefined);
}
function drawTile(c:Ctx,tile:Tile|undefined,w:number,h:number,overscan=0):boolean{
 if(!tile)return false;const img=atlases.get(tile[0]);if(!img)return false;
 const tw=img.naturalWidth/2,th=img.naturalHeight/2;
 // Trim the grid divider. Cover the stage without stretching the illustration.
 const x=(tile[1]%2)*tw+3,y=Math.floor(tile[1]/2)*th+3,sw=tw-6,sh=th-6;
 const scale=Math.max(w/sw,h/sh),dw=sw*scale*(1+overscan),dh=sh*scale*(1+overscan);
 c.drawImage(img,x,y,sw,sh,(w-dw)/2,(h-dh)*.64,dw,dh);return true;
}
export function drawIllustratedLocation(c:Ctx,location:HorrorLocation,w:number,h:number,night:boolean):boolean{
 if(night)return drawTile(c,locations[location],w,h); c.save();c.filter='brightness(1.35) saturate(.82)';const ok=drawTile(c,locations[location],w,h);c.restore();return ok;
}
export function drawIllustratedDetail(c:Ctx,action:HorrorAction,w:number,h:number,p:number):boolean{
 return drawTile(c,details[action],w,h,.04*p);
}
