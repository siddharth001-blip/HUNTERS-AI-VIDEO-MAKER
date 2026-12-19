import type {
  ApiErrorPayload,
  AspectRatioImage,
  AspectRatioVideo,
  ChatMessage,
  ExportJob,
  LanguageOption,
  SfxKind,
  StudioProject,
  UploadedMediaAsset,
  VideoQuality,
  VoiceStyle,
} from '../types/studio';

export class StudioApiError extends Error {
  payload: ApiErrorPayload;
  status: number;

  constructor(payload: ApiErrorPayload, status: number) {
    super(payload.error || 'Request failed');
    this.payload = payload;
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!res.ok) {
    throw new StudioApiError(
      {
        error: data.error || `Request failed with HTTP ${res.status}`,
        code: data.code,
        requiresPaidKey: data.requiresPaidKey,
        model: data.model,
        hint: data.hint,
      },
      res.status
    );
  }
  return data;
}

export const studioApi = {
  uploadMedia: (params: { name: string; mimeType: string; dataUrl: string }) =>
    requestJson<{ asset: UploadedMediaAsset }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getStatus: () =>
    requestJson<{ ok: boolean; hasApiKey: boolean; ffmpegReady: boolean; models: Record<string, string> }>(
      '/api/status'
    ),

  listProjects: () => requestJson<{ projects: StudioProject[] }>('/api/projects'),

  saveProject: (project: StudioProject) =>
    requestJson<{ project: StudioProject }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(project),
    }),

  deleteProject: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  generateStory: (params: {
    prompt: string;
    category: string;
    durationSec: number;
    language: LanguageOption;
    aspectRatio: AspectRatioVideo;
    quality: VideoQuality;
    useHighThinking: boolean;
  }) =>
    requestJson<{
      blueprint: {
        title: string;
        storyOutline: string;
        synopsis: string;
        musicPreset: SfxKind;
        characters: Array<{
          name: string;
          role: string;
          gender: 'Male' | 'Female' | 'Neutral';
          outfit: string;
          hair: string;
          accessories: string;
          expression: string;
          animation: 'Walking' | 'Running' | 'Jumping' | 'Talking' | 'Idle' | 'Surprised';
          consistencySeed: string;
          promptDescription: string;
        }>;
        scenes: Array<{
          title: string;
          durationSec: number;
          environmentPrompt: string;
          cameraAction: string;
          videoPrompt: string;
          subtitleText: string;
          sfx: SfxKind;
          dialogues: Array<{
            characterName: string;
            voiceStyle: VoiceStyle;
            text: string;
            emotion?: string;
          }>;
        }>;
        social: {
          youtubeShortsTitle: string;
          youtubeDescription: string;
          instagramCaption: string;
          tiktokCaption: string;
          hashtags: string[];
          viralOpeningHook: string;
          thumbnailPrompt: string;
        };
      };
      usedModel: string;
      thinkingSummary?: string;
    }>('/api/generate/story', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  generateImage: (params: {
    prompt: string;
    aspectRatio: AspectRatioImage;
    imageSize?: '1K' | '2K' | '4K';
    prefix?: string;
  }) =>
    requestJson<{ imageUrl: string; aspectRatio: AspectRatioImage; imageSize: string; model: string }>(
      '/api/generate/image',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),

  generateVideo: (params: {
    prompt: string;
    aspectRatio: '16:9' | '9:16';
    durationSec: number;
    resolution?: '360p' | '720p' | '1080p' | '4k';
  }) =>
    requestJson<{ videoUrl: string; aspectRatio: string; durationSec: number; model: string }>(
      '/api/generate/video',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),

  generateVoice: (params: {
    text: string;
    voiceStyle: VoiceStyle;
    language: LanguageOption;
    emotion?: string;
    useFlagship?: boolean;
  }) =>
    requestJson<{ audioUrl: string; voice: string; model: string }>('/api/generate/voice', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  generateSfx: (params: { kind: SfxKind; durationSec?: number }) =>
    requestJson<{ audioUrl: string; kind: SfxKind; durationSec: number; source: 'procedural_wav' }>(
      '/api/generate/sfx',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),

  generateMusic: (prompt: string) =>
    requestJson<{ audioUrl: string; model: string; source: 'lyria' }>('/api/generate/music', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),

  analyzeImage: (params: { imageBase64: string; mimeType: string; instruction?: string }) =>
    requestJson<{ analysis: string; model: string }>('/api/analyze/image', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  transcribeAudio: (params: { audioBase64: string; mimeType: string }) =>
    requestJson<{ transcript: string; model: string }>('/api/transcribe', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  chat: (params: {
    model: 'gemini-4-carbon' | 'gemini-4-neon' | 'gemini-helium' | 'gemini-3.5-flash-lite';
    systemInstruction?: string;
    messages: Array<Pick<ChatMessage, 'role' | 'text'>>;
  }) =>
    requestJson<{ text: string; model: string; thoughtSummary?: string }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  startResearch: (params: { prompt: string; mode: 'deep_research' | 'quick_search' }) =>
    requestJson<{
      interactionId?: string;
      status: string;
      mode: string;
      reportText?: string;
      thoughts?: string[];
      citations?: Array<{ title?: string; url: string }>;
    }>('/api/research/start', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getResearchStatus: (interactionId: string) =>
    requestJson<{
      interactionId: string;
      status: string;
      reportText: string;
      thoughts: string[];
      citations: Array<{ title?: string; url: string }>;
      error?: string;
    }>(`/api/research/status/${encodeURIComponent(interactionId)}`),

  semanticSearch: (params: { query: string; items: Array<{ id: string; text: string }> }) =>
    requestJson<{ results: Array<{ id: string; score: number }>; model: string }>(
      '/api/search/semantic',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),

  startExportMp4: (project: StudioProject) =>
    requestJson<{ job: ExportJob }>('/api/export/mp4', {
      method: 'POST',
      body: JSON.stringify({ project }),
    }),

  getExportStatus: (jobId: string) =>
    requestJson<{ job: ExportJob }>(`/api/export/status/${encodeURIComponent(jobId)}`),

  downloadSrt: async (project: StudioProject) => {
    const res = await fetch('/api/export/srt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
    });
    if (!res.ok) throw new Error('Could not export subtitles.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'subtitles'}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
