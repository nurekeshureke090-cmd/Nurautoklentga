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
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      `zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${width}x${height}:fps=${fps}`,
      'setsar=1',
      // Cinematic color grade
      'eq=contrast=1.05:saturation=1.08:brightness=0.01:gamma=0.97',
      'vignette=PI/4.5',
      'unsharp=5:5:0.5:5:5:0.0',
      // Very subtle film grain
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

  private async createImageSegment(
    imagePath: string,
    audioPath: string,
    outputPath: string,
    resolution: string,
    fps: number,
    slice: { start: number; duration: number },
    style: MotionStyle,
    shotIndex: number,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const [width, height] = resolution.split('x').map(Number);
      const audioSeconds = slice.duration > 0 ? slice.duration : 5;
      const frames = Math.max(1, Math.round(audioSeconds * fps));
      const maxZoom = MAX_ZOOM_BASE + (shotIndex % 4) * MAX_ZOOM_STEP;

      const command = ffmpeg()
        .input(imagePath)
        .input(audioPath);

      if (slice.duration > 0) {
        command.inputOptions([
          `-ss ${slice.start.toFixed(3)}`,
          `-t ${slice.duration.toFixed(3)}`,
        ]);
      }

      command
        .outputOptions([
          '-c:v libx264',
          '-preset fast',
          '-crf 19',
          '-profile:v high',
          '-level 4.1',
          '-c:a aac',
          '-b:a 192k',
          '-ar 44100',
          '-ac 2',
          '-shortest',
          `-vf ${this.buildMotionFilter(width, height, fps, frames, style, maxZoom)}`,
          `-r ${fps}`,
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  private async createVideoSegment(
    videoPath: string,
    audioPath: string,
    outputPath: string,
    resolution: string,
    fps: number,
    slice: { start: number; duration: number },
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const [width, height] = resolution.split('x').map(Number);

      const command = ffmpeg()
        .input(videoPath)
        .input(audioPath);

      if (slice.duration > 0) {
        command.inputOptions([
          `-ss ${slice.start.toFixed(3)}`,
          `-t ${slice.duration.toFixed(3)}`,
        ]);
      }

      command
        .outputOptions([
          '-c:v libx264',
          '-preset fast',
          '-crf 19',
          '-profile:v high',
          '-level 4.1',
          '-c:a aac',
          '-b:a 192k',
          '-ar 44100',
          '-ac 2',
          '-shortest',
          `-vf ${this.buildVideoClipFilter(width, height)}`,
          `-r ${fps}`,
        ])
        .output(outputPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(err))
        .run();
    });
  }

  private async crossfadeSegments(
    segments: string[],
    outputPath: string,
    crossfadeDuration: number,
    resolution: string,
    fps: number,
  ): Promise<void> {
    if (segments.length === 0) return;

    if (segments.length === 1) {
      await fs.copyFile(segments[0], outputPath);
      return;
    }

    // For 2+ segments, use xfade filter for smooth crossfade transitions
    // Build in pairs to avoid ffmpeg filter complexity limits
    if (segments.length === 2) {
      await this.xfadePair(segments[0], segments[1], outputPath, crossfadeDuration, resolution, fps);
      return;
    }

    // For many segments: chain crossfades in pairs, then concat results
    // Split into small groups and crossfade within each, then concat groups
    const tempOutputs: string[] = [];
    try {
      // Process pairs with crossfade
      let i = 0;
      while (i < segments.length) {
        if (i + 1 < segments.length) {
          const pairOutput = path.join(TEMP_DIR, `xfade-pair-${Date.now()}-${i}.mp4`);
          await this.xfadePair(segments[i], segments[i + 1], pairOutput, crossfadeDuration, resolution, fps);
          tempOutputs.push(pairOutput);
          i += 2;
        } else {
          tempOutputs.push(segments[i]);
          i += 1;
        }
      }

      // If we have multiple pairs, concat them (stream copy since they share params)
      if (tempOutputs.length === 1) {
        if (tempOutputs[0] !== segments[segments.length - 1]) {
          await fs.rename(tempOutputs[0], outputPath);
        } else {
          await fs.copyFile(tempOutputs[0], outputPath);
        }
      } else {
        await this.concatSegments(tempOutputs, outputPath);
      }
    } finally {
      for (const tmp of tempOutputs) {
        if (!segments.includes(tmp)) {
          await fs.unlink(tmp).catch(() => {});
        }
      }
    }
  }

  private async xfadePair(
    input1: string,
    input2: string,
    outputPath: string,
    crossfadeDuration: number,
    _resolution: string,
    fps: number,
  ): Promise<void> {
    const dur1 = await this.probeDuration(input1);
    const offset = Math.max(0, dur1 - crossfadeDuration);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(input1)
        .input(input2)
        .complexFilter([
          `[0:v][1:v]xfade=transition=fade:duration=${fmt(crossfadeDuration)}:offset=${fmt(offset)},format=yuv420p[vout]`,
          `[0:a][1:a]acrossfade=d=${fmt(crossfadeDuration)}:c1=tri:c2=tri[aout]`,
        ])
        .outputOptions([
          '-map [vout]',
          '-map [aout]',
          '-c:v libx264',
          '-preset fast',
          '-crf 19',
          '-profile:v high',
          '-level 4.1',
          '-c:a aac',
          '-b:a 192k',
          '-ar 44100',
          '-ac 2',
          `-r ${fps}`,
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

      const { title, parts, resolution = '1920x1080', fps = 30, transition = 'fade' } = request;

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
        totalAudioSeconds += audioDuration;

        const shotCount = item.mediaPaths.length;

        if (shotCount <= 1 || audioDuration <= 0) {
          const media = item.mediaPaths[0] ?? { path: '', isVideo: false };
          jobs.push({
            part: item.part,
            shotIndex: 0,
            shotCount: Math.max(shotCount, 1),
            mediaPath: media.path,
            isVideo: media.isVideo,
            audioPath: item.audioPath,
            slice: null,
            duration: audioDuration > 0 ? audioDuration : 5,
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

      // ── 4) Render segments ──
      const segments: string[] = [];

      try {
        for (let i = 0; i < jobs.length; i++) {
          const job = jobs[i];
          const segmentPath = path.join(
            TEMP_DIR,
            `segment-${job.part}-${job.shotIndex + 1}-${Date.now()}-${i}.mp4`
          );

          logger.info(`Creating segment ${i + 1}/${jobs.length}`, {
            part: job.part,
            shot: `${job.shotIndex + 1}/${job.shotCount}`,
            motion: job.style,
            isVideo: job.isVideo,
          });

          if (job.isVideo) {
            await this.createVideoSegment(
              job.mediaPath,
              job.audioPath,
              segmentPath,
              resolution,
              fps,
              job.slice ?? { start: 0, duration: job.duration },
            );
          } else {
            await this.createImageSegment(
              job.mediaPath,
              job.audioPath,
              segmentPath,
              resolution,
              fps,
              job.slice ?? { start: 0, duration: job.duration },
              job.style,
              job.shotIndex,
            );
          }

          onProgress?.(i + 1, jobs.length + 1, `Segment ${i + 1}/${jobs.length} tayyor`);
          segments.push(segmentPath);
        }

        // ── 5) Combine with crossfade transitions ──
        const safeTitle = title.replace(/[^a-zA-Z0-9-_]/g, '_').substring(0, 50) || 'video';
        const fileName = `${safeTitle}-${Date.now()}.mp4`;
        const videoPath = path.join(VIDEO_DIR, fileName);

        logger.info('Combining segments', {
          totalSegments: segments.length,
          transition,
        });

        onProgress?.(jobs.length, jobs.length + 1, 'Segmentlar birlashtirilmoqda...');

        const useCrossfade = transition === 'fade' && segments.length > 1;

        if (useCrossfade) {
          await this.crossfadeSegments(segments, videoPath, CROSSFADE_SECONDS, resolution, fps);
        } else {
          await this.concatSegments(segments, videoPath);
        }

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
        for (const segment of segments) {
          await fs.unlink(segment).catch(() => {});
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
