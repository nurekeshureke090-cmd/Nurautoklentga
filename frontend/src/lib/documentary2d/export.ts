'use client';
import { ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeAudio, type AudioCodec, type WrappedCanvas } from 'mediabunny';
import { drawFrame, drawOpeningTitle, type Beat } from './engine';

/** Hook video is muted: the separately generated narration covers the entire timeline. */
export async function exportDocumentary(beats: Beat[], audio: AudioBuffer, progress: (p: number) => void, signal: AbortSignal, title = '', hook?: Blob): Promise<Blob> {
  if (typeof VideoEncoder === 'undefined') throw new Error('WebCodecs mavjud emas. Yangi Chrome yoki Edge brauzerini ishlating.');
  const options = { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate };
  const codec: AudioCodec | null = await canEncodeAudio('aac', options) ? 'aac' : await canEncodeAudio('opus', options) ? 'opus' : null;
  if (!codec) throw new Error('Brauzer audio kodlashni qo‘llab-quvvatlamaydi.');
  const canvas = document.createElement('canvas'); canvas.width=1920; canvas.height=1080;
  const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Canvas ochilmadi.');
  const target = new BufferTarget(); const output = new Output({ format: new Mp4OutputFormat({fastStart:'in-memory'}), target });
  const video = new CanvasSource(canvas, {codec:'avc',quality:QUALITY_HIGH,keyFrameInterval:2}); const sound=new AudioBufferSource({codec,bitrate:128000});
  output.addVideoTrack(video,{frameRate:30}); output.addAudioTrack(sound);
  let input:Input | undefined; let iterator:AsyncGenerator<WrappedCanvas | null, void, unknown> | undefined;
  try {
    const frames=Math.ceil(audio.duration*30);let hookFrames=0;
    if(hook) {
      input=new Input({source:new BlobSource(hook),formats:ALL_FORMATS});
      const track=await input.getPrimaryVideoTrack();
      if(!track || !(await track.canDecode())) throw new Error('Pavo videosini brauzer o‘qiy olmadi. Boshqa brauzerni sinang.');
      const start=Math.max(0,await track.getFirstTimestamp()), end=await track.computeDuration();
      if(!Number.isFinite(end) || end<=start) throw new Error('Pavo videosining davomiyligi noto‘g‘ri.');
      hookFrames=Math.min(frames,Math.floor((end-start)*30));
      if(!hookFrames)throw new Error('Pavo videosi juda qisqa.');
      const times=Array.from({length:hookFrames},(_,i)=>start+i/30);
      iterator=new CanvasSink(track,{width:1920,height:1080,fit:'cover'}).canvasesAtTimestamps(times);
    }
    await output.start(); await sound.add(audio); sound.close();
    for(let i=0;i<frames;i++) {
      if(signal.aborted) throw new DOMException('Bekor qilindi','AbortError');
      if(i<hookFrames && iterator){const frame=await iterator.next();if(frame.done || !frame.value)throw new Error('Pavo videosining biror kadri o‘qilmadi.');ctx.drawImage(frame.value.canvas,0,0,1920,1080);drawOpeningTitle(ctx,i/30,1920,1080,title);}
      else drawFrame(ctx,beats,i/30,1920,1080,title);
      await video.add(i/30,1/30);
      if(i%10===0) {progress((i+1)/frames); await new Promise<void>(r=>setTimeout(r,0));}
    }
    video.close(); await output.finalize();
  } catch(e) { try {await output.cancel();} catch {} throw e; }
  finally {try {await iterator?.return();} catch {} input?.dispose();}
  if(!target.buffer) throw new Error('MP4 bo‘sh.');
  progress(1); return new Blob([target.buffer],{type:'video/mp4'});
}
