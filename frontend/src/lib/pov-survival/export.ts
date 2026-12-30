'use client';
import { AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, StreamTarget, canEncodeAudio } from 'mediabunny';
import {renderSurvival} from './render';
import {planShots,type Story,type Timing} from './story';
export async function exportSurvival(story:Story, audio:Uint8Array, signal:AbortSignal, report:(s:string)=>void, hd:boolean,timings?:Timing[]){
 if(typeof VideoEncoder==='undefined')throw Error('Chrome/Edge with WebCodecs is required.');
 const ac=new AudioContext({sampleRate:24000});let voice:AudioBuffer;
 try{voice=await ac.decodeAudioData(audio.slice().buffer as ArrayBuffer);}finally{await ac.close();}
 const shots=planShots(story,voice.duration,timings),fps=24,frames=Math.ceil(voice.duration*fps);
 const canvas=document.createElement('canvas');canvas.width=hd?1920:1280;canvas.height=hd?1080:720;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable.');
 const codecs={numberOfChannels:voice.numberOfChannels,sampleRate:voice.sampleRate};const codec=await canEncodeAudio('aac',codecs)?'aac':await canEncodeAudio('opus',codecs)?'opus':null;if(!codec)throw Error('Audio encoding unavailable.');
 const parts:Blob[]=[];let position=0;
 const output=new Output({format:new Mp4OutputFormat({fastStart:'fragmented',minimumFragmentDuration:4}),target:new StreamTarget(new WritableStream({write(chunk){if(chunk.position!==position)throw Error('MP4 sequence error');parts.push(new Blob([chunk.data]));position+=chunk.data.byteLength;}}),{chunked:true,chunkSize:4*1024*1024})});
 const video=new CanvasSource(canvas,{codec:'avc',bitrate:hd?2_200_000:1_300_000,keyFrameInterval:2});const sound=new AudioBufferSource({codec,bitrate:96000});output.addVideoTrack(video,{frameRate:fps});output.addAudioTrack(sound);await output.start();
 let offset=0;const block=async()=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');const n=Math.min(voice.length-offset,voice.sampleRate*4);if(!n)return;const a=new AudioBuffer({length:n,numberOfChannels:voice.numberOfChannels,sampleRate:voice.sampleRate});for(let i=0;i<voice.numberOfChannels;i++)a.copyToChannel(voice.getChannelData(i).subarray(offset,offset+n),i);await sound.add(a);offset+=n;};
 try{for(let i=0;i<frames;i++){if(signal.aborted)throw new DOMException('Cancelled','AbortError');const t=i/fps;if(offset<voice.length&&t*voice.sampleRate>=offset-1)await block();renderSurvival(ctx,shots,t,canvas.width,canvas.height);await video.add(t,1/fps);if(i%24===0){report('MP4: '+Math.round(i/frames*100)+'% · '+i+'/'+frames+' frames');await new Promise(r=>setTimeout(r,0));}}while(offset<voice.length)await block();sound.close();video.close();await output.finalize();}
 catch(e){await output.cancel().catch(()=>undefined);throw e;}
 if(!position)throw Error('Empty export');return new Blob(parts,{type:'video/mp4'});
}
