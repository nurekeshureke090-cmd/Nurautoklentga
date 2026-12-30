import assert from 'node:assert/strict';
import test from 'node:test';
import {directHorrorBeats} from '../src/lib/horror2d/cinematic-plan';
import {generateUniqueCast} from '../src/lib/horror2d/cast';
const cast=generateUniqueCast('test',[{id:'mara',name:'Mara',role:'hero',gender:'female'},{id:'john',name:'John',role:'side',gender:'male'},{id:'ghost',name:'Ghost',role:'ghost',gender:'male'}]);
const make=(texts:string[])=>directHorrorBeats(texts.map((text,i)=>({text,start:i*5,end:i*5+5,part:0})),cast,'test');
test('Narration drives location, action, weather, and continuous cut timings',()=>{
 const shots=make(['Mara walked in the snowy forest.','She heard a radio.','Mara entered the cabin.','She opened the door slowly.','The lights went out.']);
 assert.equal(shots[0]?.directed?.location,'forest');assert.equal(shots[0]?.directed?.weather,'snow');
 const radio=shots.filter(s=>s.directed?.action==='radio');assert.ok(radio.length);assert.ok(radio.every(s=>s.directed?.location==='forest'));assert.ok(radio.some(s=>s.directed?.view==='detail'));
 const door=shots.filter(s=>s.directed?.action==='door_open');assert.ok(door.length>1);assert.ok(door.every(s=>s.directed?.location==='cabin'));assert.equal(door[0]?.directed?.actionStart,0);assert.equal(door.at(-1)?.directed?.actionEnd,1);
 assert.ok(shots.some(s=>s.directed?.action==='blackout'));
 assert.equal(shots[0]?.start,0);assert.equal(shots.at(-1)?.end,25);
 assert.ok(shots.every((s,i)=>s.end>s.start&&(!i||Math.abs(s.start-shots[i-1]!.end)<1e-6)));
 assert.ok(shots.every(s=>s.actors?.every(a=>a.castId==='mara')));
});
test('Location references after toward do not teleport a walking actor',()=>{
 const shots=make(['Mara stood in the office.','She walked down the hallway toward the basement.','Mara entered the basement.']);
 assert.ok(shots.filter(s=>s.directed?.beat.includes('toward')).every(s=>s.directed?.location==='hallway'));
 assert.equal(shots.at(-1)?.directed?.location,'basement');
});

test('A remote caller does not teleport the character to the caller location',()=>{
 const shots=make(['Mara waited at the roadside.','The screen showed an incoming call from the station.']);
 assert.ok(shots.every(s=>s.directed?.location==='road'));
});
