import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../../utils/logger.js';
import {
  type VideoGenerationRequest,
  type VideoGenerationResponse,
} from './video.types.js';

const STORAGE_DIR = path.join(process.cwd(), 'storage');
const VIDEO_DIR = path.join(STORAGE_DIR, 'videos');
const TEMP_DIR = path.join(STORAGE_DIR, 'temp');

const MAX_SEGMENTS = 400;
const CROSSFADE_SECONDS = 0.6;
const MAX_ZOOM_BASE = 1.18;
const MAX_ZOOM_STEP = 0.04;

/**
 * O'tish uslublari. FFmpeg xfade 56 ta turni biladi; bu yerda kinematografik
 * ko'rinadiganlari tanlangan va ketma-ket kadrlarda aylantiriladi, shunda
 * montaj bir xil fade'dan iborat bo'lib qolmaydi.
 */
const TRANSITION_SETS = {
  // Hujjatli / hikoya uslubi — yumshoq, bosiq
  cinematic: [
    'fade', 'smoothleft', 'fadeblack', 'circleopen',
    'dissolve', 'smoothup', 'radial', 'smoothright',
  ],
  // Tezroq, dinamik — qisqa videolar uchun
  dynamic: [
    'slideleft', 'zoomin', 'wiperight', 'squeezeh',
    'slideup', 'diagtl', 'coverleft', 'zoomin',
  ],
  // Faqat fade (eski xatti-harakat)
  fade: ['fade'],
  slide: ['slideleft', 'slideright', 'slideup', 'slidedown'],
} as const;

type TransitionStyle = keyof typeof TRANSITION_SETS;

const MOTION_STYLES = [
  'push-in',
  'pull-out',
  'pan-right',
  'pan-left',
  'drift-up',
  'drift-down',
  'diagonal-tl',
  'diagonal-br',
  'slow-orbit',
  'breathe',
] as const;

type MotionStyle = (typeof MOTION_STYLES)[number];

const fmt = (value: number): string => value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');

export class VideoInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VideoInputError';
  }
}

interface SegmentJob {
  part: number;
  shotIndex: number;
  shotCount: number;
  mediaPath: string;
  isVideo: boolean;
  audioPath: string;
  slice: { start: number; duration: number } | null;
  duration: number;
  style: MotionStyle;
}

export class VideoService {
  private urlToPath(value: string): string {
    let raw = (value ?? '').trim();

    if (/^https?:\/\//i.test(raw)) {
      try {
        raw = new URL(raw).pathname;
      } catch { /* continue */ }
    }

    raw = raw.replace(/^\/api(?=\/)/, '');

    const storageRoot = path.resolve(STORAGE_DIR);
    const isInsideStorage = (candidate: string): boolean =>
      candidate === storageRoot || candidate.startsWith(storageRoot + path.sep);

    const candidates = [
      path.resolve(process.cwd(), raw.replace(/^[/\\]+/, '')),
      path.resolve(raw),
    ].filter(isInsideStorage);

    if (candidates.length === 0) {
      throw new VideoInputError(
        `Media fayl storage papkasidan tashqarida: ${path.basename(raw)}`
      );
    }

    return candidates[0];
  }

  private buildMotionFilter(
    width: number,
    height: number,
    fps: number,
    frames: number,
    style: MotionStyle,
    maxZoom: number,
  ): string {
    const span = Math.max(frames - 1, 1);
    const step = (maxZoom - 1) / span;
    const progress = `(on/${span})`;
    // Smooth easing: ease-in-out cubic approximation
    const eased = `(3*${progress}*${progress}-2*${progress}*${progress}*${progress})`;

    let z: string;
    let x = 'iw/2-(iw/zoom/2)';
    let y = 'ih/2-(ih/zoom/2)';

    switch (style) {
      case 'push-in':
        z = `min(1+${fmt(step)}*on,${fmt(maxZoom)})`;
        break;
      case 'pull-out':
        z = `if(eq(on,0),${fmt(maxZoom)},max(1.001,${fmt(maxZoom)}-${fmt(step)}*on))`;
        break;
      case 'pan-right':
        z = `1.08+0.08*${eased}`;
        x = `(iw-iw/zoom)*${eased}`;
        break;
      case 'pan-left':
        z = `1.16-0.08*${eased}`;
        x = `(iw-iw/zoom)*(1-${eased})`;
        break;
      case 'drift-up':
        z = `1.10+0.10*${eased}`;
        y = `(ih-ih/zoom)*(1-${eased})`;
        break;
      case 'drift-down':
        z = `1.10+0.10*${eased}`;
        y = `(ih-ih/zoom)*${eased}`;
        break;
      case 'diagonal-tl':
        z = `1.06+0.12*${eased}`;
        x = `(iw-iw/zoom)*(1-${eased})`;
        y = `(ih-ih/zoom)*(1-${eased})`;
        break;
      case 'diagonal-br':
        z = `1.14-0.06*${eased}`;
        x = `(iw-iw/zoom)*${eased}`;
        y = `(ih-ih/zoom)*${eased}`;
        break;
      case 'slow-orbit': {
        const radius = 0.03;
        z = `1.12+0.06*${eased}`;
        x = `iw/2-(iw/zoom/2)+iw*${fmt(radius)}*sin(2*PI*${progress})`;
        y = `ih/2-(ih/zoom/2)+ih*${fmt(radius)}*cos(2*PI*${progress})`;
        break;
      }
      case 'breathe':
        z = `1.08+0.10*sin(PI*${progress})`;
        break;
    }

    const chain: string[] = [
      // Zoompan pikselga yaxlitlaydi va sekin harakatda "sakrash" beradi.
      // Ikki barobar kattaroqda ishlab, keyin kichraytirsak — harakat silliq.
      `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase`,
      `crop=${width * 2}:${height * 2}`,
      `zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${width * 2}x${height * 2}:fps=${fps}`,
      `scale=${width}:${height}:flags=lanczos`,
      'setsar=1',

      // Kino rang gradatsiyasi: soyalar ko'kroq, yorug'lik iliqroq
      // (teal-orange) — kinoda keng ishlatiladigan ko'rinish.
      'colorbalance=rs=-0.05:gs=-0.02:bs=0.08:rm=0.02:bm=-0.02:rh=0.07:gh=0.02:bh=-0.05',
      'eq=contrast=1.08:saturation=1.10:brightness=0.008:gamma=0.96',
      'vignette=PI/4.5',
      'unsharp=5:5:0.6:5:5:0.0',

      // Juda yengil plyonka donasi
      'noise=alls=2:allf=t',
      'format=yuv420p',
    ];

    return chain.join(',');
  }

  private buildVideoClipFilter(
    width: number,
    height: number,
  ): string {
    return [
      `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`,
      'eq=contrast=1.03:saturation=1.05:brightness=0.005',
      'format=yuv420p',
    ].join(',');
  }

  /** Segmentlar uchun umumiy video kodek parametrlari */
  private videoCodecOptions(fps: number): string[] {
    return [
      '-an', // ovozsiz: audio alohida, uzluksiz treyk sifatida qo'shiladi
      '-c:v libx264',
      '-preset fast',
      '-crf 19',
      '-profile:v high',
      '-level 4.1',
      '-pix_fmt yuv420p',
      `-r ${fps}`,
    ];
  }

  /**
   * Rasmdan ovozsiz video segment.
   *
   * Davomiylik = audio bo'lagi + crossfade. Qo'shimcha crossfade ulushi
   * keyingi segment bilan ustma-ust tushadi, shuning uchun zanjir
   * yig'ilgach umumiy uzunlik audio bilan mos keladi.
   */
  private async createImageSegment(
    imagePath: string,
    outputPath: string,
    resolution: string,
    fps: number,
    durationSeconds: number,
    style: MotionStyle,
    shotIndex: number,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const [width, height] = resolution.split('x').map(Number);
      const frames = Math.max(1, Math.round(durationSeconds * fps));
      const maxZoom = MAX_ZOOM_BASE + (shotIndex % 4) * MAX_ZOOM_STEP;

      ffmpeg()
        .input(imagePath)
        .outputOptions([
          ...this.videoCodecOptions(fps),
          `-t ${durationSeconds.toFixed(3)}`,
          `-vf ${this.buildMotionFilter(width, height, fps, frames, style, maxZoom)}`,
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  /** Veo klipidan ovozsiz video segment (zoompan qo'llanmaydi) */
  private async createVideoSegment(
    videoPath: string,
    outputPath: string,
    resolution: string,
    fps: number,
    durationSeconds: number,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const [width, height] = resolution.split('x').map(Number);

      ffmpeg()
        .input(videoPath)
        .inputOptions(['-stream_loop -1']) // klip kalta bo'lsa takrorlanadi
        .outputOptions([
          ...this.videoCodecOptions(fps),
          `-t ${durationSeconds.toFixed(3)}`,
          `-vf ${this.buildVideoClipFilter(width, height)}`,
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  /**
   * Barcha segmentlarni BIR filter zanjirida crossfade bilan ulaydi.
   *
   * Avvalgi amalga oshirish segmentlarni juftlab birlashtirardi, natijada
   * o'tishlar navbatma-navbat silliq va keskin bo'lib chiqardi. Endi
   * xfade ketma-ket zanjirlanadi.
   *
   * O'tish turi har kadrda aylanadi (TRANSITION_SETS) — bitta fade'dan
   * iborat monoton montaj o'rniga jonli ritm beradi.
   */
  private async chainCrossfade(
    segments: string[],
    durations: number[],
    outputPath: string,
    crossfade: number,
    fps: number,
    style: TransitionStyle = 'cinematic',
  ): Promise<void> {
    if (segments.length === 1) {
      await fs.copyFile(segments[0]!, outputPath);
      return;
    }

    const set = TRANSITION_SETS[style] ?? TRANSITION_SETS.cinematic;
    const filters: string[] = [];
    const used: string[] = [];
    let label = '0:v';
    let acc = durations[0]!;

    for (let i = 1; i < segments.length; i++) {
      const offset = Math.max(0, acc - crossfade);
      const out = i === segments.length - 1 ? 'vout' : `x${i}`;
      const kind = set[(i - 1) % set.length]!;
      used.push(kind);

      filters.push(
        `[${label}][${i}:v]xfade=transition=${kind}:duration=${fmt(crossfade)}:offset=${fmt(offset)}[${out}]`
      );
      label = out;
      acc = acc + durations[i]! - crossfade;
    }

    logger.info('O\'tishlar', { uslub: style, turlar: used.join(', ') });

    return new Promise((resolve, reject) => {
      const command = ffmpeg();
      for (const seg of segments) command.input(seg);

      command
        .complexFilter(filters.join(';'))
        .outputOptions([
          '-map [vout]',
          '-an',
          '-c:v libx264',
          '-preset fast',
          '-crf 19',
          '-profile:v high',
          '-level 4.1',
          '-pix_fmt yuv420p',
          `-r ${fps}`,
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  /** Qismlar audiosini bitta uzluksiz treykka ulaydi (nutq kesilmaydi) */
  private async buildAudioTrack(audioPaths: string[], outputPath: string): Promise<void> {
    if (audioPaths.length === 1) {
      return new Promise((resolve, reject) => {
        ffmpeg()
          .input(audioPaths[0]!)
          .outputOptions(['-c:a aac', '-b:a 192k', '-ar 44100', '-ac 2'])
          .output(outputPath)
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .run();
      });
    }

    return new Promise((resolve, reject) => {
      const command = ffmpeg();
      for (const p of audioPaths) command.input(p);

      const inputs = audioPaths.map((_, i) => `[${i}:a]`).join('');
      command
        .complexFilter(`${inputs}concat=n=${audioPaths.length}:v=0:a=1[aout]`)
        .outputOptions(['-map [aout]', '-c:a aac', '-b:a 192k', '-ar 44100', '-ac 2'])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  /** Video va audio treyklarini birlashtirish */
  private async muxAudioVideo(
    videoPath: string,
    audioPath: string,
    outputPath: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(videoPath)
        .input(audioPath)
        .outputOptions([
          '-map 0:v:0',
          '-map 1:a:0',
          '-c:v copy',
          '-c:a aac',
          '-b:a 192k',
          '-ar 44100',
          '-ac 2',
          '-shortest',
          '-movflags +faststart',
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  private async concatSegments(
    segments: string[],
    outputPath: string
  ): Promise<void> {
    const listPath = path.join(TEMP_DIR, `concat-${Date.now()}.txt`);
    const listContent = segments.map((s) => `file '${s}'`).join('\n');
    await fs.writeFile(listPath, listContent);

    const run = (copy: boolean): Promise<void> =>
      new Promise((resolve, reject) => {
        const command = ffmpeg()
          .input(listPath)
          .inputOptions(['-f concat', '-safe 0'])
          .outputOptions(
            copy
              ? ['-c copy', '-movflags +faststart']
              : [
                  '-c:v libx264',
                  '-preset fast',
                  '-crf 19',
                  '-profile:v high',
                  '-level 4.1',
                  '-pix_fmt yuv420p',
                  '-c:a aac',
                  '-b:a 192k',
                  '-ar 44100',
                  '-ac 2',
                  '-movflags +faststart',
                ]
          )
          .output(outputPath)
          .on('end', () => resolve())
          .on('error', (err) => reject(err));

        command.run();
      });

    try {
      await run(true);
    } catch (copyError) {
      logger.warn('Concat with stream copy failed, re-encoding instead', {
        error: copyError instanceof Error ? copyError.message : 'Unknown error',
      });
      await run(false);
    } finally {
      await fs.unlink(listPath).catch(() => {});
    }
  }

  private async probeDuration(filePath: string): Promise<number> {
    return new Promise((resolve) => {
      ffmpeg.ffprobe(filePath, (_err, data) => {
        const duration = data?.format?.duration;
        resolve(
          typeof duration === 'number' && Number.isFinite(duration)
            ? Math.round(duration * 100) / 100
            : 0
        );
      });
    });
  }

  async generateVideo(
    request: VideoGenerationRequest,
    onProgress?: (done: number, total: number, message?: string) => void
  ): Promise<VideoGenerationResponse> {
    const startTime = Date.now();

    try {
      await fs.mkdir(VIDEO_DIR, { recursive: true });
      await fs.mkdir(TEMP_DIR, { recursive: true });

      const { title, parts, resolution = '1920x1080', fps = 30, transition = 'cinematic' } = request;

      logger.info('Starting video generation', {
        title,
        totalParts: parts.length,
        resolution,
        fps,
        transition,
      });

      // ── 1) Resolve paths ──
      const prepared = parts.map((part) => {
        const imageUrls = part.imageUrls?.length
          ? part.imageUrls
          : part.imageUrl
            ? [part.imageUrl]
            : [];

        const videoIndicesSet = new Set(part.videoIndices ?? []);

        return {
          part: part.part,
          audioPath: this.urlToPath(part.audioUrl),
          mediaPaths: imageUrls.map((url, idx) => ({
            path: this.urlToPath(url),
            isVideo: videoIndicesSet.has(idx) || url.includes('/storage/videos/'),
          })),
        };
      });

      // ── 2) Check all files exist ──
      const missing: string[] = [];
      for (const item of prepared) {
        try {
          await fs.access(item.audioPath);
        } catch {
          missing.push(`${item.part}-qism audio: ${path.basename(item.audioPath)}`);
        }

        for (const media of item.mediaPaths) {
          try {
            await fs.access(media.path);
          } catch {
            missing.push(`${item.part}-qism media: ${path.basename(media.path)}`);
          }
        }
      }

      if (missing.length > 0) {
        throw new VideoInputError(
          `Media fayllar serverda topilmadi (${missing.length}): ${missing.slice(0, 4).join('; ')}`
        );
      }

      // ── 3) Build segment plan ──
      const jobs: SegmentJob[] = [];
      let totalAudioSeconds = 0;

      for (const item of prepared) {
        const audioDuration = await this.probeDuration(item.audioPath);
        if (!Number.isFinite(audioDuration) || audioDuration <= 0) {
          throw new VideoInputError(`${item.part}-qism ovozining davomiyligini aniqlab bo‘lmadi.`);
        }
        totalAudioSeconds += audioDuration;

        const shotCount = item.mediaPaths.length;

        if (shotCount <= 1) {
          const media = item.mediaPaths[0] ?? { path: '', isVideo: false };
          jobs.push({
            part: item.part,
            shotIndex: 0,
            shotCount: Math.max(shotCount, 1),
            mediaPath: media.path,
            isVideo: media.isVideo,
            audioPath: item.audioPath,
            slice: null,
            duration: audioDuration,
            style: MOTION_STYLES[0],
          });
          continue;
        }

        const sliceLength = audioDuration / shotCount;

        item.mediaPaths.forEach((media, index) => {
          const start = index * sliceLength;
          const duration =
            index === shotCount - 1 ? audioDuration - start : sliceLength;

          jobs.push({
            part: item.part,
            shotIndex: index,
            shotCount,
            mediaPath: media.path,
            isVideo: media.isVideo,
            audioPath: item.audioPath,
            slice: { start, duration },
            duration,
            style: MOTION_STYLES[jobs.length % MOTION_STYLES.length],
          });
        });
      }

      if (jobs.length > MAX_SEGMENTS) {
        throw new VideoInputError(
          `Juda ko'p kadr: ${jobs.length}. Iltimos, kadr sonini kamaytiring (maksimum ${MAX_SEGMENTS}).`
        );
      }

      logger.info('Rendering segments', {
        segments: jobs.length,
        audioSeconds: Math.round(totalAudioSeconds),
      });

      onProgress?.(0, jobs.length + 1, `${jobs.length} segment render qilinadi`);

      // ── 4) Render ovozsiz video segmentlari ──
      const segments: string[] = [];
      const durations: number[] = [];
      const scratch: string[] = [];

      const useCrossfade = transition !== 'none' && jobs.length > 1;
      // Crossfade ulushi keyingi segment bilan ustma-ust tushadi
      const overlap = useCrossfade ? CROSSFADE_SECONDS : 0;

      try {
        for (let i = 0; i < jobs.length; i++) {
          const job = jobs[i];
          const segmentPath = path.join(
            TEMP_DIR,
            `segment-${job.part}-${job.shotIndex + 1}-${Date.now()}-${i}.mp4`
          );

          // Oxirgi segmentga qo'shimcha ulush kerak emas
          const isLast = i === jobs.length - 1;
          const segDuration = job.duration + (isLast ? 0 : overlap);

          logger.info(`Creating segment ${i + 1}/${jobs.length}`, {
            part: job.part,
            shot: `${job.shotIndex + 1}/${job.shotCount}`,
            motion: job.style,
            isVideo: job.isVideo,
            seconds: Math.round(segDuration * 100) / 100,
          });

          if (job.isVideo) {
            await this.createVideoSegment(job.mediaPath, segmentPath, resolution, fps, segDuration);
          } else {
            await this.createImageSegment(
              job.mediaPath, segmentPath, resolution, fps,
              segDuration, job.style, job.shotIndex,
            );
          }

          onProgress?.(i + 1, jobs.length + 3, `Segment ${i + 1}/${jobs.length} tayyor`);
          segments.push(segmentPath);
          durations.push(segDuration);
        }

        const safeTitle = title.replace(/[^a-zA-Z0-9-_]/g, '_').substring(0, 50) || 'video';
        const fileName = `${safeTitle}-${Date.now()}.mp4`;
        const videoPath = path.join(VIDEO_DIR, fileName);
        const stamp = Date.now();

        // ── 5) Video zanjiri ──
        logger.info('Combining segments', { totalSegments: segments.length, transition });
        onProgress?.(jobs.length, jobs.length + 3, 'Kadrlar birlashtirilmoqda...');

        const silentVideo = path.join(TEMP_DIR, `video-${stamp}.mp4`);
        scratch.push(silentVideo);

        if (useCrossfade) {
          await this.chainCrossfade(
            segments, durations, silentVideo, CROSSFADE_SECONDS, fps,
            transition as TransitionStyle,
          );
        } else {
          await this.concatSegments(segments, silentVideo);
        }

        // ── 6) Uzluksiz audio treyk ──
        onProgress?.(jobs.length + 1, jobs.length + 3, 'Ovoz tayyorlanmoqda...');

        const audioTrack = path.join(TEMP_DIR, `audio-${stamp}.m4a`);
        scratch.push(audioTrack);
        await this.buildAudioTrack(prepared.map((p) => p.audioPath), audioTrack);

        // ── 7) Birlashtirish ──
        onProgress?.(jobs.length + 2, jobs.length + 3, 'Yakuniy fayl yig\'ilmoqda...');
        await this.muxAudioVideo(silentVideo, audioTrack, videoPath);

        const stats = await fs.stat(videoPath);
        const duration = await this.probeDuration(videoPath);
        const executionTime = Date.now() - startTime;

        logger.info('Video generated successfully', {
          title,
          fileName,
          size: stats.size,
          duration,
          shots: segments.length,
          executionTime,
        });

        return {
          videoPath,
          videoUrl: `/storage/videos/${fileName}`,
          size: stats.size,
          duration,
          parts: parts.length,
          shots: segments.length,
          resolution,
          generatedAt: new Date().toISOString(),
        };
      } finally {
        for (const file of [...segments, ...scratch]) {
          await fs.unlink(file).catch(() => {});
        }
      }
    } catch (error) {
      logger.error('Error generating video:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  async listVideos(): Promise<Array<{ name: string; url: string; size: number; createdAt: string }>> {
    try {
      await fs.mkdir(VIDEO_DIR, { recursive: true });
      const files = await fs.readdir(VIDEO_DIR);
      const videos = [];

      for (const file of files) {
        if (!file.endsWith('.mp4')) continue;

        const filePath = path.join(VIDEO_DIR, file);
        const stats = await fs.stat(filePath);

        videos.push({
          name: file,
          url: `/storage/videos/${file}`,
          size: stats.size,
          createdAt: stats.birthtime.toISOString(),
        });
      }

      return videos.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (error) {
      logger.error('Error listing videos:', error);
      return [];
    }
  }
}
