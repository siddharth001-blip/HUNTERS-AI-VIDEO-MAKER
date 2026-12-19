import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AspectRatioVideo, ExportJob, StudioProject, VideoQuality } from '../src/types/studio';
import { synthesizeSfxWav } from './audioSynth';
import { MEDIA_DIR, ensureStorageDirs, resolveReadableAssetPath, saveMediaBuffer } from './mediaStore';

const jobs = new Map<string, ExportJob>();

export function getExportJob(jobId: string): ExportJob | undefined {
  return jobs.get(jobId);
}

function getDimensions(aspect: AspectRatioVideo, quality: VideoQuality): { width: number; height: number } {
  const scale = quality === '4K' ? 2 : quality === '1080p' ? 1.5 : 1;
  if (aspect === '9:16') {
    return {
      width: Math.round((720 * scale) / 2) * 2,
      height: Math.round((1280 * scale) / 2) * 2,
    };
  }
  if (aspect === '1:1') {
    return {
      width: Math.round((720 * scale) / 2) * 2,
      height: Math.round((720 * scale) / 2) * 2,
    };
  }
  return {
    width: Math.round((1280 * scale) / 2) * 2,
    height: Math.round((720 * scale) / 2) * 2,
  };
}

function formatSrtTime(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function generateSrtContent(project: StudioProject): string {
  let cursor = 0;
  const blocks: string[] = [];
  project.scenes.forEach((scene, i) => {
    const dur = Math.max(1, Number(scene.durationSec) || 5);
    const text = (scene.subtitleText || scene.dialogues.map((d) => `${d.characterName}: ${d.text}`).join(' ') || scene.title)
      .replace(/\r?\n/g, ' ')
      .trim();
    blocks.push(`${i + 1}\n${formatSrtTime(cursor)} --> ${formatSrtTime(cursor + dur)}\n${text}\n`);
    cursor += dur;
  });
  return blocks.join('\n');
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-600)}`));
      }
    });
  });
}

function probeDurationSec(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    );
    let out = '';
    proc.stdout.on('data', (c) => {
      out += c.toString();
    });
    proc.on('error', () => resolve(0));
    proc.on('close', () => {
      const n = parseFloat(out.trim());
      resolve(Number.isFinite(n) && n > 0 ? n : 0);
    });
  });
}

function pickFallbackArt(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes('aloo') || lower.includes('baigan') || lower.includes('food') || lower.includes('sabzi')) {
    return '/src/assets/images/reel_aloo_baigan_1797678617617.jpg';
  }
  if (lower.includes('pyaaz') || lower.includes('tamatar') || lower.includes('onion') || lower.includes('tomato')) {
    return '/src/assets/images/reel_pyaaz_tamatar_1797678617805.jpg';
  }
  if (lower.includes('real') || lower.includes('tiger') || lower.includes('3d')) {
    return '/src/assets/images/reel_cyber_tiger_1797678618502.jpg';
  }
  if (lower.includes('horror') || lower.includes('mystery') || lower.includes('school')) {
    return '/src/assets/images/genre_horror_school_1797672318744.jpg';
  }
  if (lower.includes('brookhaven') || lower.includes('rich') || lower.includes('love') || lower.includes('emotional')) {
    return '/src/assets/images/genre_brookhaven_drama_1797672319203.jpg';
  }
  if (lower.includes('noob') || lower.includes('funny') || lower.includes('challenge')) {
    return '/src/assets/images/genre_noob_vs_pro_1797672318781.jpg';
  }
  return '/src/assets/images/genre_adventure_portal_1797672319455.jpg';
}

export function startExportJob(project: StudioProject): ExportJob {
  ensureStorageDirs();
  const jobId = `exp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const hasAnyRealVideo = project.scenes.some((s) => s.mediaSource === 'omni_video' && Boolean(s.videoUrl));
  const job: ExportJob = {
    id: jobId,
    status: 'queued',
    progress: 5,
    message: 'Preparing scene assets for FFmpeg assembly...',
    mode: hasAnyRealVideo ? 'ai_video' : 'storyboard_reel',
  };
  jobs.set(jobId, job);

  // Execute async without blocking HTTP response
  void processExportJob(jobId, project);
  return job;
}

async function processExportJob(jobId: string, project: StudioProject): Promise<void> {
  const job = jobs.get(jobId);
  if (!job) return;

  const tempDir = path.resolve(MEDIA_DIR, `tmp_${jobId}`);
  const tempFilesToClean: string[] = [];

  try {
    fs.mkdirSync(tempDir, { recursive: true });
    job.status = 'rendering';
    job.progress = 10;
    job.message = 'Rendering individual scene segments...';

    const { width, height } = getDimensions(project.aspectRatio, project.quality);
    const fps = 24;
    const segmentPaths: string[] = [];
    const totalScenes = Math.max(1, project.scenes.length);

    const filterMap: Record<string, string> = {
      none: '',
      horror_dark: 'eq=contrast=1.22:brightness=-0.12:saturation=0.65',
      cyber_neon: 'eq=contrast=1.18:saturation=1.45',
      warm_cinema: 'eq=contrast=1.1:saturation=1.18,colorchannelmixer=rr=1.08:bb=0.88',
      vintage_vhs: 'eq=contrast=1.08:saturation=0.8,colorchannelmixer=rr=1.06:gg=0.98:bb=0.82',
      high_contrast: 'eq=contrast=1.3:saturation=1.3',
      bw_noir: 'hue=s=0,eq=contrast=1.3',
    };

    for (let i = 0; i < project.scenes.length; i++) {
      const scene = project.scenes[i];
      const speed = Math.max(0.5, Math.min(2, Number(scene.speed) || 1));
      const segDuration = Math.max(2, Math.min(30, (Number(scene.durationSec) || 5) / speed));
      const segPath = path.resolve(tempDir, `seg_${String(i).padStart(2, '0')}.mp4`);
      const filterExpr = filterMap[scene.filter || project.globalFilter || 'none'] || '';
      const filterSuffix = filterExpr ? `,${filterExpr}` : '';
      const voiceFiles: string[] = [];

      for (const line of scene.dialogues) {
        const p = resolveReadableAssetPath(line.audioUrl);
        if (p) voiceFiles.push(p);
      }

      // Resolve audio track for this scene: dialogue concat -> fallback SFX -> ambient silence
      const segAudioPath = path.resolve(tempDir, `aud_${String(i).padStart(2, '0')}.wav`);
      if (voiceFiles.length === 1) {
        await runFfmpeg([
          '-y',
          '-i',
          voiceFiles[0],
          '-af',
          `apad=whole_dur=${segDuration}`,
          '-t',
          String(segDuration),
          '-ar',
          '24000',
          '-ac',
          '1',
          segAudioPath,
        ]);
      } else if (voiceFiles.length > 1) {
        const listTxt = path.resolve(tempDir, `alist_${i}.txt`);
        const normList: string[] = [];
        for (let v = 0; v < voiceFiles.length; v++) {
          const nv = path.resolve(tempDir, `av_${i}_${v}.wav`);
          await runFfmpeg(['-y', '-i', voiceFiles[v], '-ar', '24000', '-ac', '1', nv]);
          normList.push(`file '${nv.replace(/'/g, "'\\''")}'`);
        }
        fs.writeFileSync(listTxt, normList.join('\n'), 'utf-8');
        await runFfmpeg([
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          listTxt,
          '-af',
          `apad=whole_dur=${segDuration}`,
          '-t',
          String(segDuration),
          '-ar',
          '24000',
          '-ac',
          '1',
          segAudioPath,
        ]);
      } else {
        const sfxExisting = resolveReadableAssetPath(scene.sfxUrl);
        if (sfxExisting) {
          await runFfmpeg([
            '-y',
            '-stream_loop',
            '-1',
            '-i',
            sfxExisting,
            '-t',
            String(segDuration),
            '-ar',
            '24000',
            '-ac',
            '1',
            '-af',
            'volume=0.45',
            segAudioPath,
          ]);
        } else {
          const wav = synthesizeSfxWav(scene.sfx || project.musicPreset || 'horror_ambience', segDuration);
          fs.writeFileSync(segAudioPath, wav);
        }
      }

      const realVideoPath = resolveReadableAssetPath(scene.videoUrl);
      const imagePath =
        resolveReadableAssetPath(scene.imageUrl) ||
        resolveReadableAssetPath(pickFallbackArt(project.category));

      if (realVideoPath) {
        const actualDur = (await probeDurationSec(realVideoPath)) || segDuration;
        const targetDur = Math.max(2, Math.min(30, actualDur / speed));
        await runFfmpeg([
          '-y',
          '-i',
          realVideoPath,
          '-i',
          segAudioPath,
          '-vf',
          `setpts=${(1 / speed).toFixed(3)}*PTS,scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}${filterSuffix},fps=${fps},format=yuv420p`,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-t',
          String(targetDur),
          '-movflags',
          '+faststart',
          segPath,
        ]);
      } else if (imagePath) {
        const totalFrames = Math.max(24, Math.round(segDuration * fps));
        const zoomExpr =
          scene.transition === 'zoom_in' || i % 2 === 0
            ? `min(zoom+0.0016,1.18)`
            : `if(eq(on,1),1.15,max(zoom-0.0014,1.0))`;
        await runFfmpeg([
          '-y',
          '-loop',
          '1',
          '-i',
          imagePath,
          '-i',
          segAudioPath,
          '-vf',
          `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${height * 2},zoompan=z='${zoomExpr}':d=${totalFrames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${width}x${height}:fps=${fps}${filterSuffix},format=yuv420p`,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-t',
          String(segDuration),
          '-shortest',
          '-movflags',
          '+faststart',
          segPath,
        ]);
      } else {
        await runFfmpeg([
          '-y',
          '-f',
          'lavfi',
          '-i',
          `color=c=#0f0f18:s=${width}x${height}:r=${fps}`,
          '-i',
          segAudioPath,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-t',
          String(segDuration),
          '-shortest',
          segPath,
        ]);
      }

      segmentPaths.push(segPath);
      job.progress = 15 + Math.round(((i + 1) / totalScenes) * 55);
      job.message = `Rendered scene ${i + 1} of ${totalScenes}...`;
    }

    job.progress = 75;
    job.message = 'Concatenating timeline scenes...';
    const concatList = path.resolve(tempDir, 'concat.txt');
    fs.writeFileSync(
      concatList,
      segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf-8'
    );

    const joinedPath = path.resolve(tempDir, 'joined.mp4');
    await runFfmpeg([
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatList,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      joinedPath,
    ]);

    job.progress = 85;
    job.message = 'Mixing background music bed...';
    const totalDuration = project.scenes.reduce((acc, s) => acc + Math.max(2, Number(s.durationSec) || 5), 0);
    const musicPath = resolveReadableAssetPath(project.musicTrackUrl);
    let musicFileToUse = musicPath;
    if (!musicFileToUse) {
      const synthBuf = synthesizeSfxWav(project.musicPreset || 'horror_ambience', Math.min(30, totalDuration));
      musicFileToUse = path.resolve(tempDir, 'bg_music.wav');
      fs.writeFileSync(musicFileToUse, synthBuf);
    }

    const mixedPath = path.resolve(tempDir, 'mixed.mp4');
    const safeVoiceVol = Math.max(0, Math.min(2, Number(project.voiceVolume ?? 1.0)));
    const safeMusicVol = Math.max(0, Math.min(2, Number(project.musicVolume ?? 0.25)));
    await runFfmpeg([
      '-y',
      '-i',
      joinedPath,
      '-stream_loop',
      '-1',
      '-i',
      musicFileToUse,
      '-filter_complex',
      `[0:a]volume=${safeVoiceVol.toFixed(2)}[va];[1:a]volume=${safeMusicVol.toFixed(2)}[ma];[va][ma]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      mixedPath,
    ]);

    job.progress = 93;
    job.message = 'Embedding subtitle track...';
    const srtContent = generateSrtContent(project);
    const srtPath = path.resolve(tempDir, 'captions.srt');
    fs.writeFileSync(srtPath, srtContent, 'utf-8');

    const finalTmpPath = path.resolve(tempDir, 'final.mp4');
    try {
      await runFfmpeg([
        '-y',
        '-i',
        mixedPath,
        '-i',
        srtPath,
        '-c:v',
        'copy',
        '-c:a',
        'copy',
        '-c:s',
        'mov_text',
        '-metadata:s:s:0',
        `language=${project.language === 'Hindi' ? 'hin' : 'eng'}`,
        '-movflags',
        '+faststart',
        finalTmpPath,
      ]);
    } catch {
      // If subtitle muxing fails for any reason, fall back cleanly to mixed MP4
      fs.copyFileSync(mixedPath, finalTmpPath);
    }

    const finalBytes = fs.readFileSync(finalTmpPath);
    const saved = saveMediaBuffer(finalBytes, 'mp4', 'export');
    tempFilesToClean.push(tempDir);

    job.status = 'done';
    job.progress = 100;
    job.outputUrl = saved.url;
    job.fileSizeBytes = finalBytes.length;
    job.message =
      job.mode === 'ai_video'
        ? 'MP4 exported with synced video clips, audio, music, and subtitles.'
        : 'Storyboard Reel MP4 exported with animated frames, audio, music, and subtitles (no paid Omni Flash clips attached).';
  } catch (err) {
    job.status = 'failed';
    job.progress = 0;
    job.error = err instanceof Error ? err.message : 'FFmpeg render failed.';
    job.message = 'Export failed.';
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}
