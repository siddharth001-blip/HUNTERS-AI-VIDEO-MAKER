import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type {
  AspectRatioImage,
  SfxKind,
  StudioProject,
  VoiceStyle,
} from './src/types/studio';
import { synthesizeSfxWav } from './server/audioSynth';
import { generateSrtContent, getExportJob, startExportJob } from './server/ffmpegRenderer';
import {
  ai,
  audioAi,
  extractCitations,
  extractFullInteractionText,
  extractThoughtSummaries,
  hasApiKey,
  mediaBetaAi,
  normalizeGeminiError,
} from './server/geminiClients';
import { attachLiveWebSocketServer } from './server/liveBridge';
import {
  deleteProject,
  ensureStorageDirs,
  loadProjects,
  resolveMediaFilePath,
  saveMediaBuffer,
  upsertProject,
} from './server/mediaStore';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '25mb' }));

ensureStorageDirs();

// Helper: pick TTS voice based on VoiceStyle & Language
function mapVoiceConfig(style: VoiceStyle): { voice: string; styleHint: string } {
  switch (style) {
    case 'Male':
      return { voice: 'Puck', styleHint: 'Natural, expressive young male gaming storyteller' };
    case 'Female':
      return { voice: 'Kore', styleHint: 'Warm, lively female creator voice' };
    case 'Funny':
      return { voice: 'Puck', styleHint: 'High-energy, comedic, playful timing' };
    case 'Deep Cinematic':
      return { voice: 'Charon', styleHint: 'Deep dramatic movie trailer narrator' };
    case 'Horror Narrator':
      return { voice: 'Fenrir', styleHint: 'Whispered, suspenseful, eerie midnight horror narrator' };
    case 'Emotional Narrator':
      return { voice: 'Zephyr', styleHint: 'Gentle, heartfelt, emotional storyteller' };
    default:
      return { voice: 'Puck', styleHint: 'Clear, engaging storyteller' };
  }
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const match = raw.match(/```json\s*([\s\S]*?)\s*```/) || raw.match(/(\{[\s\S]*\})/);
    if (match) {
      try {
        return JSON.parse(match[1]) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// -----------------------------------------------------------------------------
// HEALTH & CAPABILITIES
// -----------------------------------------------------------------------------
app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: hasApiKey(),
    ffmpegReady: true,
    models: {
      storyFast: 'gemini-helium',
      storyDeep: 'gemini-4-carbon',
      visionAnalyze: 'gemini-4-neon',
      imageGen: 'gemini-nano-banana-3',
      videoGen: 'gemini-omni-1.2-flash',
      musicGen: 'lyria-4',
      ttsStandard: 'gemini-3.8-flash-lite-tts',
      ttsMultiSpeaker: 'gemini-3.8-flash-tts',
      transcribeFile: 'gemini-3.5-transcribe',
      transcribeLive: 'gemini-3.5-transcribe-live',
      voiceLive: 'gemini-4-live',
      deepResearch: 'deep-research-preview-04-2026',
      embeddings: 'gemini-embedding-2',
    },
  });
});

// -----------------------------------------------------------------------------
// SAFE MEDIA SERVING
// -----------------------------------------------------------------------------
app.get('/api/media/:filename', (req, res) => {
  const fullPath = resolveMediaFilePath(req.params.filename);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.srt': 'text/plain; charset=utf-8',
  };
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  res.sendFile(fullPath);
});

// -----------------------------------------------------------------------------
// FREE LOCAL FILE UPLOAD (Photo / Video / Audio — Zero API Key, Zero Login)
// -----------------------------------------------------------------------------
app.post('/api/upload', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.slice(0, 120) : 'upload';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.toLowerCase() : '';
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';

  if (!dataUrl || !mimeType) {
    res.status(400).json({ error: 'Missing file data or MIME type.' });
    return;
  }

  const extByMime: Record<string, { ext: string; kind: 'image' | 'video' | 'audio' }> = {
    'image/jpeg': { ext: 'jpg', kind: 'image' },
    'image/jpg': { ext: 'jpg', kind: 'image' },
    'image/png': { ext: 'png', kind: 'image' },
    'image/webp': { ext: 'webp', kind: 'image' },
    'image/gif': { ext: 'gif', kind: 'image' },
    'video/mp4': { ext: 'mp4', kind: 'video' },
    'video/webm': { ext: 'webm', kind: 'video' },
    'video/quicktime': { ext: 'mov', kind: 'video' },
    'audio/mpeg': { ext: 'mp3', kind: 'audio' },
    'audio/mp3': { ext: 'mp3', kind: 'audio' },
    'audio/wav': { ext: 'wav', kind: 'audio' },
    'audio/x-wav': { ext: 'wav', kind: 'audio' },
    'audio/mp4': { ext: 'm4a', kind: 'audio' },
    'audio/ogg': { ext: 'ogg', kind: 'audio' },
    'audio/webm': { ext: 'webm', kind: 'audio' },
  };

  const entry = extByMime[mimeType];
  if (!entry) {
    res.status(400).json({ error: `Unsupported file type: ${mimeType}. Upload JPG, PNG, WebP, MP4, WebM, MP3, or WAV.` });
    return;
  }

  const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
    res.status(400).json({ error: 'File must be between 1 byte and 20 MB.' });
    return;
  }

  const saved = saveMediaBuffer(buffer, entry.ext, `up_${entry.kind}`);
  res.json({
    asset: {
      id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      kind: entry.kind,
      mimeType,
      url: saved.url,
      sizeBytes: buffer.length,
      createdAt: new Date().toISOString(),
    },
  });
});

// -----------------------------------------------------------------------------
// PROJECTS CRUD
// -----------------------------------------------------------------------------
app.get('/api/projects', (_req, res) => {
  res.json({ projects: loadProjects() });
});

app.post('/api/projects', (req, res) => {
  const body = req.body as StudioProject;
  if (!body || typeof body.id !== 'string' || typeof body.title !== 'string') {
    res.status(400).json({ error: 'Invalid project payload.' });
    return;
  }
  const saved = upsertProject(body);
  res.json({ project: saved });
});

app.delete('/api/projects/:id', (req, res) => {
  const removed = deleteProject(req.params.id);
  if (!removed) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ ok: true });
});

// -----------------------------------------------------------------------------
// 1. AUTOMATED STORY, CHARACTERS, SCENES & SOCIAL PACKAGE GENERATION
// -----------------------------------------------------------------------------
const storyRequestSchema = z.object({
  prompt: z.string().min(4).max(2000),
  category: z.string().min(2).max(120),
  durationSec: z.number().min(10).max(300),
  language: z.enum(['English', 'Hindi', 'Hinglish']),
  aspectRatio: z.enum(['9:16', '16:9', '1:1']),
  quality: z.enum(['720p', '1080p', '4K']),
  useHighThinking: z.boolean().optional(),
});

app.post('/api/generate/story', async (req, res) => {
  const parsed = storyRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid video idea and settings.' });
    return;
  }

  const { prompt, category, durationSec, language, aspectRatio, quality, useHighThinking } = parsed.data;
  const targetScenes = durationSec <= 15 ? 3 : durationSec <= 30 ? 4 : durationSec <= 60 ? 6 : 8;
  const perSceneSec = Math.max(4, Math.round(durationSec / targetScenes));
  const model = useHighThinking ? 'gemini-4-carbon' : 'gemini-helium';

  const systemInstruction = `You are the master automated showrunner for HUNTER ROBLOX AI.
Design an original, high-retention Roblox-style blocky 3D viral video production plan.
Respond ONLY with valid JSON matching the exact schema requested.
Language requirement: All spoken dialogue lines, subtitles, story title, opening hook, and captions must be written in natural ${language}.
Visual prompts (environmentPrompt, videoPrompt, promptDescription, thumbnailPrompt) should always be in crisp cinematic English describing blocky 3D toy-like game characters with consistent appearance across every scene (never mention copyrighted brand logos or real trademarked assets).
Ensure total scene durations roughly equal ${durationSec} seconds across exactly ${targetScenes} scenes.`;

  const userPrompt = `Create a complete production blueprint for:
Idea: ${prompt}
Category: ${category}
Target Duration: ${durationSec} seconds (${targetScenes} scenes, ~${perSceneSec}s each)
Aspect Ratio: ${aspectRatio}
Quality: ${quality}
Language: ${language}

Allowed sfx values: comedy_bounce, desi_beat, horror_ambience, suspense_pulse, footsteps, door_creak, funny_boing, cinematic_boom, adventure_synth.
Allowed voiceStyle values: Male, Female, Funny, Deep Cinematic, Horror Narrator, Emotional Narrator.
Allowed animation values: Walking, Running, Jumping, Talking, Idle, Surprised.`;

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      storyOutline: { type: 'string' },
      synopsis: { type: 'string' },
      musicPreset: {
        type: 'string',
        enum: [
          'comedy_bounce',
          'desi_beat',
          'horror_ambience',
          'suspense_pulse',
          'footsteps',
          'door_creak',
          'funny_boing',
          'cinematic_boom',
          'adventure_synth',
        ],
      },
      characters: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string' },
            gender: { type: 'string', enum: ['Male', 'Female', 'Neutral'] },
            outfit: { type: 'string' },
            hair: { type: 'string' },
            accessories: { type: 'string' },
            expression: { type: 'string' },
            animation: {
              type: 'string',
              enum: ['Walking', 'Running', 'Jumping', 'Talking', 'Idle', 'Surprised'],
            },
            consistencySeed: { type: 'string' },
            promptDescription: { type: 'string' },
          },
          required: [
            'name',
            'role',
            'gender',
            'outfit',
            'hair',
            'accessories',
            'expression',
            'animation',
            'consistencySeed',
            'promptDescription',
          ],
        },
      },
      scenes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            durationSec: { type: 'integer' },
            environmentPrompt: { type: 'string' },
            cameraAction: { type: 'string' },
            videoPrompt: { type: 'string' },
            subtitleText: { type: 'string' },
            sfx: {
              type: 'string',
              enum: [
                'comedy_bounce',
                'desi_beat',
                'horror_ambience',
                'suspense_pulse',
                'footsteps',
                'door_creak',
                'funny_boing',
                'cinematic_boom',
                'adventure_synth',
              ],
            },
            dialogues: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  characterName: { type: 'string' },
                  voiceStyle: {
                    type: 'string',
                    enum: [
                      'Male',
                      'Female',
                      'Funny',
                      'Deep Cinematic',
                      'Horror Narrator',
                      'Emotional Narrator',
                    ],
                  },
                  text: { type: 'string' },
                  emotion: { type: 'string' },
                },
                required: ['characterName', 'voiceStyle', 'text'],
              },
            },
          },
          required: ['title', 'durationSec', 'environmentPrompt', 'cameraAction', 'videoPrompt', 'subtitleText', 'sfx', 'dialogues'],
        },
      },
      social: {
        type: 'object',
        properties: {
          youtubeShortsTitle: { type: 'string' },
          youtubeDescription: { type: 'string' },
          instagramCaption: { type: 'string' },
          tiktokCaption: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          viralOpeningHook: { type: 'string' },
          thumbnailPrompt: { type: 'string' },
        },
        required: [
          'youtubeShortsTitle',
          'youtubeDescription',
          'instagramCaption',
          'tiktokCaption',
          'hashtags',
          'viralOpeningHook',
          'thumbnailPrompt',
        ],
      },
    },
    required: ['title', 'storyOutline', 'synopsis', 'musicPreset', 'characters', 'scenes', 'social'],
  };

  try {
    const interaction = await ai.interactions.create({
      model,
      input: userPrompt,
      system_instruction: systemInstruction,
      ...(useHighThinking ? { generation_config: { thinking_level: 'high' } } : {}),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      store: false,
    });

    const rawText = extractFullInteractionText(interaction as never);
    const data = safeParseJson<Record<string, unknown>>(rawText);
    if (!data) {
      res.status(502).json({
        error: 'Story generator returned an unreadable response. Please retry.',
      });
      return;
    }

    const thoughts = extractThoughtSummaries(interaction as never);

    res.json({
      blueprint: data,
      usedModel: model,
      thinkingSummary: thoughts.join(' ').slice(0, 600) || undefined,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 2. IMAGE GENERATION (gemini-nano-banana-3 with full aspect ratio control)
// -----------------------------------------------------------------------------
const imageSchema = z.object({
  prompt: z.string().min(4).max(2000),
  aspectRatio: z.enum(['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9']).default('1:1'),
  imageSize: z.enum(['1K', '2K', '4K']).default('1K'),
  prefix: z.string().optional(),
});

app.post('/api/generate/image', async (req, res) => {
  const parsed = imageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid image generation request.' });
    return;
  }

  const { prompt, aspectRatio, imageSize, prefix } = parsed.data;
  const model = 'gemini-nano-banana-3';

  try {
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio as AspectRatioImage,
        image_size: imageSize,
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({
        error: 'No image data returned from Gemini.',
        model,
      });
      return;
    }

    const mime = img.mime_type || 'image/png';
    const ext = mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
    const saved = saveMediaBuffer(Buffer.from(img.data, 'base64'), ext, prefix || 'img');

    res.json({
      imageUrl: saved.url,
      aspectRatio,
      imageSize,
      model,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 3. VIDEO GENERATION (gemini-omni-1.2-flash via v1beta Interactions API)
// -----------------------------------------------------------------------------
const videoSchema = z.object({
  prompt: z.string().min(4).max(2000),
  aspectRatio: z.enum(['16:9', '9:16']).default('9:16'),
  durationSec: z.number().min(3).max(15).default(6),
  resolution: z.enum(['360p', '720p', '1080p', '4k']).default('720p'),
});

app.post('/api/generate/video', async (req, res) => {
  const parsed = videoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video generation request.' });
    return;
  }

  const { prompt, aspectRatio, durationSec, resolution } = parsed.data;
  const model = 'gemini-omni-1.2-flash';

  try {
    const interaction = await mediaBetaAi.interactions.create(
      {
        model,
        input: prompt,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration: `${Math.round(durationSec)}s`,
          resolution,
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        res.status(502).json({ error: 'Unexpected video output host returned by API.' });
        return;
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Video download failed: HTTP ${upstream.status}` });
        return;
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      res.status(502).json({
        error: `No video output returned (status: ${interaction.status ?? 'unknown'}).`,
        model,
      });
      return;
    }

    const saved = saveMediaBuffer(videoBuffer, 'mp4', 'omni');
    res.json({
      videoUrl: saved.url,
      aspectRatio,
      durationSec,
      resolution,
      model,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 4. CHARACTER VOICE TTS (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)
// -----------------------------------------------------------------------------
const ttsSchema = z.object({
  text: z.string().min(1).max(1200),
  voiceStyle: z.enum([
    'Male',
    'Female',
    'Funny',
    'Deep Cinematic',
    'Horror Narrator',
    'Emotional Narrator',
  ]),
  language: z.enum(['English', 'Hindi', 'Hinglish']).default('English'),
  emotion: z.string().optional(),
  useFlagship: z.boolean().optional(),
});

app.post('/api/generate/voice', async (req, res) => {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voice request.' });
    return;
  }

  const { text, voiceStyle, language, emotion, useFlagship } = parsed.data;
  const model = useFlagship ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
  const mapped = mapVoiceConfig(voiceStyle);
  const langCode = language === 'Hindi' ? 'hi-IN' : 'en-US';

  try {
    const interaction = await audioAi.interactions.create({
      model,
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: emotion ? `${mapped.styleHint}, emotion: ${emotion}` : mapped.styleHint,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: mapped.voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio returned from TTS model.', model });
      return;
    }

    const saved = saveMediaBuffer(Buffer.from(audio.data, 'base64'), 'wav', 'voice');
    res.json({ audioUrl: saved.url, voice: mapped.voice, model });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 5. MUSIC GENERATION (lyria-4) + ORIGINAL PROCEDURAL SFX WAV GENERATOR
// -----------------------------------------------------------------------------
app.post('/api/generate/sfx', (req, res) => {
  const kind = (req.body?.kind || 'horror_ambience') as SfxKind;
  const durationSec = Number(req.body?.durationSec) || 6;
  const allowed: SfxKind[] = [
    'horror_ambience',
    'suspense_pulse',
    'footsteps',
    'door_creak',
    'funny_boing',
    'cinematic_boom',
    'adventure_synth',
    'comedy_bounce',
    'desi_beat',
  ];
  const safeKind = allowed.includes(kind) ? kind : 'horror_ambience';
  const wav = synthesizeSfxWav(safeKind, durationSec);
  const saved = saveMediaBuffer(wav, 'wav', `sfx_${safeKind}`);
  res.json({
    audioUrl: saved.url,
    kind: safeKind,
    durationSec: Math.max(1.5, Math.min(durationSec, 30)),
    source: 'procedural_wav',
  });
});

app.post('/api/generate/music', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (prompt.length < 4) {
    res.status(400).json({ error: 'Provide a music mood or description.' });
    return;
  }
  const model = 'lyria-4';
  try {
    const interaction = await mediaBetaAi.interactions.create({
      model,
      input: prompt,
      store: false,
    });
    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No music returned from Lyria 4.', model });
      return;
    }
    const ext = (audio.mime_type || '').includes('wav') ? 'wav' : 'mp3';
    const saved = saveMediaBuffer(Buffer.from(audio.data, 'base64'), ext, 'music');
    res.json({ audioUrl: saved.url, model, source: 'lyria' });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 6. IMAGE ANALYSIS (gemini-4-neon)
// -----------------------------------------------------------------------------
app.post('/api/analyze/image', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
  const instruction =
    typeof req.body?.instruction === 'string' && req.body.instruction.trim()
      ? req.body.instruction.trim()
      : 'Analyze this reference image and convert it into a Roblox-style blocky 3D character sheet description, scene environment prompt, camera angle, and viral story idea.';

  if (!imageBase64) {
    res.status(400).json({ error: 'Upload an image to analyze.' });
    return;
  }
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const model = 'gemini-4-neon';

  try {
    const interaction = await ai.interactions.create({
      model,
      input: [
        { type: 'image', mime_type: mimeType, data: cleanBase64 },
        { type: 'text', text: instruction },
      ],
      system_instruction:
        'You are a Roblox-style 3D visual director. Inspect the uploaded image carefully and output concrete, structured guidance: Subject & Character Traits, Environment & Lighting, Suggested Camera Movement, and a ready-to-use Video Prompt.',
      store: false,
    });
    res.json({
      analysis: extractFullInteractionText(interaction as never),
      model,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 7. AUDIO TRANSCRIPTION (gemini-3.5-transcribe)
// -----------------------------------------------------------------------------
app.post('/api/transcribe', async (req, res) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
  if (!audioBase64) {
    res.status(400).json({ error: 'Upload or record audio to transcribe.' });
    return;
  }
  const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
  const model = 'gemini-3.5-transcribe';

  try {
    const interaction = await audioAi.interactions.create({
      model,
      input: [
        { type: 'audio', data: cleanBase64, mime_type: mimeType },
        { type: 'text', text: 'Transcribe this audio accurately in its original language (English, Hindi, or Hinglish).' },
      ],
      store: false,
    });
    res.json({
      transcript: extractFullInteractionText(interaction as never),
      model,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 8. MULTI-TURN GEMINI CHATBOT (carbon / neon / helium / flash-lite)
// -----------------------------------------------------------------------------
const chatSchema = z.object({
  model: z.enum(['gemini-4-carbon', 'gemini-4-neon', 'gemini-helium', 'gemini-3.5-flash-lite']),
  systemInstruction: z.string().max(2000).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(4000),
      })
    )
    .min(1)
    .max(30),
});

app.post('/api/chat', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message payload.' });
    return;
  }

  const { model, systemInstruction, messages } = parsed.data;
  const inputSteps = messages.map((m) =>
    m.role === 'user'
      ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] }
      : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] }
  );

  try {
    const interaction = await ai.interactions.create({
      model,
      input: inputSteps as never,
      system_instruction:
        systemInstruction ||
        'You are the creative AI director inside HUNTER ROBLOX AI. Help creators script, package, and direct viral blocky 3D Roblox-style videos.',
      ...(model === 'gemini-4-carbon' ? { generation_config: { thinking_level: 'high' } } : {}),
      store: false,
    });

    const text = extractFullInteractionText(interaction as never);
    const thoughts = extractThoughtSummaries(interaction as never);
    res.json({
      text,
      model,
      thoughtSummary: thoughts.join(' ').slice(0, 500) || undefined,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 9. DEEP RESEARCH (deep-research-preview-04-2026) & QUICK GROUNDED SEARCH
// -----------------------------------------------------------------------------
app.post('/api/research/start', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const mode = req.body?.mode === 'quick_search' ? 'quick_search' : 'deep_research';
  if (prompt.length < 4) {
    res.status(400).json({ error: 'Enter a research topic.' });
    return;
  }

  if (mode === 'quick_search') {
    const model = 'gemini-helium';
    try {
      const interaction = await ai.interactions.create({
        model,
        input: `Research current viral trends, hooks, and audience insights for Roblox-style short videos on this topic:\n${prompt}\n\nProvide concise, actionable takeaways with specific content ideas.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      res.json({
        status: 'completed',
        mode,
        reportText: extractFullInteractionText(interaction as never),
        citations: extractCitations(interaction as never),
        thoughts: extractThoughtSummaries(interaction as never),
      });
    } catch (err) {
      const norm = normalizeGeminiError(err, model);
      res.status(norm.status).json(norm);
    }
    return;
  }

  const agent = 'deep-research-preview-04-2026';
  try {
    const interaction = await ai.interactions.create({
      agent,
      input: prompt,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
      },
      background: true,
    } as never);

    res.json({
      interactionId: interaction.id,
      status: interaction.status || 'in_progress',
      mode,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, agent);
    res.status(norm.status).json(norm);
  }
});

app.get('/api/research/status/:interactionId', async (req, res) => {
  const interactionId = req.params.interactionId;
  if (!interactionId || !/^[a-zA-Z0-9._-]+$/.test(interactionId)) {
    res.status(400).json({ error: 'Invalid interaction ID.' });
    return;
  }
  try {
    const result = await ai.interactions.get(interactionId);
    const status = result.status || 'in_progress';
    res.json({
      interactionId,
      status,
      reportText: extractFullInteractionText(result as never),
      thoughts: extractThoughtSummaries(result as never),
      citations: extractCitations(result as never),
      error: (result as { error?: string }).error,
    });
  } catch (err) {
    const norm = normalizeGeminiError(err, 'deep-research-preview-04-2026');
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 10. SMART SEMANTIC SEARCH & MATCH (gemini-embedding-2 cosine similarity)
// -----------------------------------------------------------------------------
app.post('/api/search/semantic', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const items = Array.isArray(req.body?.items)
    ? (req.body.items as Array<{ id: string; text: string }>).slice(0, 40)
    : [];

  if (!query || items.length === 0) {
    res.status(400).json({ error: 'Provide a search query and items to rank.' });
    return;
  }

  const model = 'gemini-embedding-2';
  try {
    const result = await ai.models.embedContent({
      model,
      contents: [query, ...items.map((it) => it.text)],
    });

    const vectors = result.embeddings?.map((e) => e.values || []) || [];
    if (vectors.length < items.length + 1) {
      res.status(502).json({ error: 'Embedding service returned incomplete vectors.', model });
      return;
    }

    const queryVec = vectors[0];
    const ranked = items
      .map((it, idx) => ({
        id: it.id,
        score: cosineSimilarity(queryVec, vectors[idx + 1]),
      }))
      .sort((a, b) => b.score - a.score);

    res.json({ results: ranked, model });
  } catch (err) {
    const norm = normalizeGeminiError(err, model);
    res.status(norm.status).json(norm);
  }
});

// -----------------------------------------------------------------------------
// 11. REAL FFMPEG MP4 EXPORT & SRT SUBTITLE EXPORT
// -----------------------------------------------------------------------------
app.post('/api/export/mp4', (req, res) => {
  const project = req.body?.project as StudioProject | undefined;
  if (!project || !Array.isArray(project.scenes) || project.scenes.length === 0) {
    res.status(400).json({ error: 'Project must contain at least one scene to export.' });
    return;
  }
  const job = startExportJob(project);
  res.json({ job });
});

app.get('/api/export/status/:jobId', (req, res) => {
  const job = getExportJob(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Export job not found.' });
    return;
  }
  res.json({ job });
});

app.post('/api/export/srt', (req, res) => {
  const project = req.body?.project as StudioProject | undefined;
  if (!project || !Array.isArray(project.scenes)) {
    res.status(400).json({ error: 'Invalid project.' });
    return;
  }
  const srt = generateSrtContent(project);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hunter-roblox-subtitles.srt"`);
  res.send(srt);
});

// -----------------------------------------------------------------------------
// START SERVER + VITE MIDDLEWARE (dev) / STATIC DIST (prod)
// -----------------------------------------------------------------------------
async function bootstrap() {
  const server = http.createServer(app);
  attachLiveWebSocketServer(server);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // When HMR/WS is disabled in preview environments, Vite 8's default /@vite/client
    // still attempts a WebSocket handshake that fails with "WebSocket closed without opened."
    // Serve a clean shim preserving Vite's CSS/HMR helper exports with zero WebSocket connections.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, window.location.origin);
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve(distDir, 'src/assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HUNTER ROBLOX AI server listening on http://0.0.0.0:${PORT}`);
  });
}

void bootstrap();
