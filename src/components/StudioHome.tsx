import { useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Music,
  Play,
  Trash2,
  Upload,
  Video,
  Wand2,
} from 'lucide-react';
import {
  APP_LOGO,
  APP_NAME,
  APP_TAGLINE,
  ASPECT_RATIO_VIDEO_OPTIONS,
  DURATION_OPTIONS,
  HERO_ART,
  LANGUAGE_OPTIONS,
  QUALITY_OPTIONS,
  SHOWCASE_PRESETS,
  VIRAL_CATEGORIES,
} from '../lib/constants';
import { studioApi, StudioApiError } from '../lib/api';
import { readFileAsDataUrl } from '../lib/audioUtils';
import type {
  ApiErrorPayload,
  AspectRatioVideo,
  LanguageOption,
  PipelineStepState,
  UploadedMediaAsset,
  VideoQuality,
} from '../types/studio';
import { ErrorBanner } from './ErrorBanner';
import { PipelineTracker } from './PipelineTracker';

export interface GenerationOptions {
  prompt: string;
  category: string;
  durationSec: number;
  language: LanguageOption;
  aspectRatio: AspectRatioVideo;
  quality: VideoQuality;
  mode: 'free_instant' | 'cloud_ai';
  useHighThinking: boolean;
  autoGenerateImages: boolean;
  autoGenerateVideos: boolean;
  autoGenerateVoices: boolean;
  autoGenerateMusic: boolean;
  uploads: UploadedMediaAsset[];
}

interface StudioHomeProps {
  isGenerating: boolean;
  pipeline: PipelineStepState[] | null;
  error: ApiErrorPayload | string | null;
  onDismissError: () => void;
  onGenerate: (options: GenerationOptions) => void;
  onOpenEditor: () => void;
  onOpenChat: () => void;
  onOpenRealReels: () => void;
  hasProject: boolean;
  runTitle?: string;
  runStartedAt?: number;
  runEndedAt?: number;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function StudioHome({
  isGenerating,
  pipeline,
  error,
  onDismissError,
  onGenerate,
  onOpenEditor,
  onOpenChat,
  onOpenRealReels,
  hasProject,
  runTitle,
  runStartedAt,
  runEndedAt,
}: StudioHomeProps) {
  const [prompt, setPrompt] = useState(
    'Raat ke 12 baje noob ek haunted school mein ghusta hai aur usse ek mysterious monster dikhta hai!'
  );
  const [category, setCategory] = useState<string>(VIRAL_CATEGORIES[0]);
  const [durationPreset, setDurationPreset] = useState<number>(30);
  const [customDuration, setCustomDuration] = useState<number>(45);
  const [language, setLanguage] = useState<LanguageOption>('Hinglish');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioVideo>('9:16');
  const [quality, setQuality] = useState<VideoQuality>('720p');

  // Default: 100% Free Instant mode (Zero API key, Zero Login!)
  const [mode, setMode] = useState<'free_instant' | 'cloud_ai'>('free_instant');
  const [useHighThinking, setUseHighThinking] = useState(false);
  const [autoGenerateImages, setAutoGenerateImages] = useState(false);
  const [autoGenerateVideos, setAutoGenerateVideos] = useState(false);
  const [autoGenerateVoices, setAutoGenerateVoices] = useState(false);
  const [autoGenerateMusic, setAutoGenerateMusic] = useState(false);

  // Uploaded user files (photo / video / audio)
  const [uploads, setUploads] = useState<UploadedMediaAsset[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Free browser speech dictation
  const [isDictating, setIsDictating] = useState(false);
  const [localError, setLocalError] = useState<ApiErrorPayload | string | null>(null);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);

  const effectiveDuration =
    durationPreset === -1 ? Math.max(10, Math.min(300, customDuration)) : durationPreset;

  const toggleFreeDictation = () => {
    if (isDictating) {
      recogRef.current?.stop();
      setIsDictating(false);
      return;
    }
    setLocalError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setLocalError('Voice dictation requires Chrome on Android or Desktop.');
      return;
    }
    const recog = new SR();
    recog.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    recog.continuous = false;
    recog.interimResults = false;
    recog.onresult = (event) => {
      const last = event.results[event.results.length - 1]?.[0]?.transcript || '';
      if (last.trim()) {
        setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${last.trim()}` : last.trim()));
      }
    };
    recog.onerror = () => {
      setIsDictating(false);
      setLocalError('Microphone permission denied or no speech detected.');
    };
    recog.onend = () => setIsDictating(false);
    recogRef.current = recog;
    setIsDictating(true);
    recog.start();
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setLocalError(null);
    setIsUploading(true);
    try {
      const added: UploadedMediaAsset[] = [];
      for (const file of files.slice(0, 6)) {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await studioApi.uploadMedia({
          name: file.name,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
        });
        added.push(res.asset);
      }
      setUploads((prev) => [...prev, ...added]);
    } catch (err) {
      if (err instanceof StudioApiError) setLocalError(err.payload);
      else setLocalError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    onGenerate({
      prompt: prompt.trim(),
      category,
      durationSec: effectiveDuration,
      language,
      aspectRatio,
      quality,
      mode,
      useHighThinking,
      autoGenerateImages,
      autoGenerateVideos,
      autoGenerateVoices,
      autoGenerateMusic,
      uploads,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-12 space-y-6">
      {/* Cinematic Blue Neon Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-sky-400/30 bg-[#071226] shadow-[0_0_40px_-16px_rgba(14,165,233,0.45)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-center space-y-3.5">
            <div className="flex items-center gap-3">
              <img
                src={APP_LOGO}
                alt="HUNTER AI VIDEO MAKER logo"
                className="w-12 h-12 rounded-xl border border-cyan-400/50 object-cover shadow-[0_0_24px_-4px_rgba(34,211,238,0.7)]"
              />
              <div>
                <div className="font-display text-base font-extrabold tracking-wide text-white">
                  {APP_NAME}
                </div>
                <div className="text-[11px] font-medium text-cyan-300">
                  {APP_TAGLINE}
                </div>
              </div>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.1] text-balance">
              One Prompt. Real Sound. Cinematic Edit.
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/75 leading-relaxed max-w-lg">
              Idea likho ya bolo — automatic story, voice, sound, music, viral CapCut subtitles aur MP4 download seedha phone par.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenRealReels}
                className="btn-shimmer inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-cyan-500 rounded-lg glow-primary transition-all whitespace-nowrap"
              >
                3D Reels (Aloo Baigan)
              </button>
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-sky-100 border border-sky-400/30 bg-sky-500/10 rounded-lg hover:bg-sky-500/20 transition-colors whitespace-nowrap"
              >
                AI Chat
              </button>
              {hasProject && (
                <button
                  type="button"
                  onClick={onOpenEditor}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-cyan-200 border border-cyan-400/35 rounded-lg hover:bg-cyan-500/10 transition-colors whitespace-nowrap"
                >
                  <Film className="w-4 h-4" />
                  Edit
                </button>
              )}
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-[160px] lg:min-h-full bg-[#050e1f]">
            <img
              src={HERO_ART}
              alt="HUNTER AI VIDEO MAKER studio artwork"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071226] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#071226] lg:via-[#071226]/25 lg:to-transparent" />
          </div>
        </div>
      </section>

      <ErrorBanner error={error} onDismiss={onDismissError} />
      <ErrorBanner error={localError} onDismiss={() => setLocalError(null)} />

      {/* Main Free Generator Form */}
      <form onSubmit={handleSubmit} className="studio-surface neon-border rounded-2xl p-4 sm:p-7 space-y-5">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#030712] border border-white/10">
            <button
              type="button"
              onClick={() => setMode('free_instant')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'free_instant'
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              100% Free Mode (No API)
            </button>
            <button
              type="button"
              onClick={() => setMode('cloud_ai')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'cloud_ai'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Optional Gemini Cloud AI
            </button>
          </div>
          <span className="text-[11px] text-zinc-400">
            {mode === 'free_instant'
              ? 'Zero login · Instant story + viral auto-edit + FFmpeg MP4'
              : 'Uses GEMINI_API_KEY in Settings > Secrets'}
          </span>
        </div>

        {/* Prompt + Free Mic + Upload */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="video-idea" className="font-display text-base sm:text-lg font-semibold text-white">
              Video idea batao ya bolo
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleFreeDictation}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  isDictating
                    ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                    : 'border-sky-400/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                }`}
              >
                {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {isDictating ? 'Stop Mic' : 'Voice Mic'}
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-cyan-400/40 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Upload Photo / Video / Audio
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                accept="image/*,video/*,audio/*"
                className="hidden"
                onChange={handleUploadFiles}
              />
            </div>
          </div>

          <textarea
            id="video-idea"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Idea likho ya Voice Mic dabake bolo... (Hindi / Hinglish / English)"
            className="w-full rounded-xl bg-[#030712] border border-white/15 px-4 py-3 text-sm sm:text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400/70 focus:ring-2 focus:ring-sky-500/20 resize-y"
          />

          {/* Uploaded Files Strip */}
          {uploads.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {uploads.map((u) => (
                <div
                  key={u.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#050e1f] px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  {u.kind === 'image' && <ImageIcon className="w-3.5 h-3.5 text-sky-400" />}
                  {u.kind === 'video' && <Video className="w-3.5 h-3.5 text-sky-400" />}
                  {u.kind === 'audio' && <Music className="w-3.5 h-3.5 text-emerald-400" />}
                  <span className="truncate max-w-[140px]">{u.name}</span>
                  <button
                    type="button"
                    aria-label="Remove upload"
                    onClick={() => setUploads((prev) => prev.filter((x) => x.id !== u.id))}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category Selector */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-400">Video Style / Category</div>
          <div className="flex flex-wrap gap-1.5">
            {VIRAL_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'bg-blue-600/35 text-white border border-cyan-400/60'
                      : 'bg-white/[0.03] text-zinc-300 border border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {cat.replace(/^Roblox\s+/i, '')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Settings */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/10">
          <div className="space-y-1">
            <label htmlFor="duration-select" className="text-xs text-zinc-400">Duration</label>
            <select
              id="duration-select"
              value={durationPreset}
              onChange={(e) => setDurationPreset(Number(e.target.value))}
              className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs sm:text-sm text-white"
            >
              {DURATION_OPTIONS.map((d) => (
                <option key={d.label} value={d.seconds}>{d.label}</option>
              ))}
            </select>
            {durationPreset === -1 && (
              <input
                type="number"
                min={10}
                max={300}
                value={customDuration}
                onChange={(e) => setCustomDuration(Number(e.target.value))}
                className="w-full rounded-lg bg-[#030712] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white"
              />
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="language-select" className="text-xs text-zinc-400">Language</label>
            <select
              id="language-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageOption)}
              className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs sm:text-sm text-white"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="aspect-select" className="text-xs text-zinc-400">Ratio</label>
            <select
              id="aspect-select"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as AspectRatioVideo)}
              className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs sm:text-sm text-white"
            >
              {ASPECT_RATIO_VIDEO_OPTIONS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="quality-select" className="text-xs text-zinc-400">Quality</label>
            <select
              id="quality-select"
              value={quality}
              onChange={(e) => setQuality(e.target.value as VideoQuality)}
              className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs sm:text-sm text-white"
            >
              {QUALITY_OPTIONS.map((q) => (
                <option key={q.value} value={q.value}>{q.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional Cloud toggles only when Cloud AI mode is chosen */}
        {mode === 'cloud_ai' && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-white/10 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={useHighThinking} onChange={(e) => setUseHighThinking(e.target.checked)} />
              <span>Carbon High Thinking</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={autoGenerateImages} onChange={(e) => setAutoGenerateImages(e.target.checked)} />
              <span>Scene Art (Paid)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={autoGenerateVideos} onChange={(e) => setAutoGenerateVideos(e.target.checked)} />
              <span>Omni Video (Paid)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={autoGenerateVoices} onChange={(e) => setAutoGenerateVoices(e.target.checked)} />
              <span>Cloud TTS</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={autoGenerateMusic} onChange={(e) => setAutoGenerateMusic(e.target.checked)} />
              <span>Lyria Music (Paid)</span>
            </label>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <p className="text-xs text-zinc-400">
            {mode === 'free_instant'
              ? 'Free Mode builds your script, viral CapCut subtitles, filter, transitions, SFX, and opens the editor immediately.'
              : 'Cloud mode calls Gemini API endpoints and honestly reports any billing-restricted step.'}
          </p>
          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="btn-shimmer inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 text-sm font-bold text-white glow-primary transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Building Video...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                {mode === 'free_instant' ? 'Create & Auto-Edit Free' : 'Generate with Cloud AI'}
              </>
            )}
          </button>
        </div>
      </form>

      {pipeline && (
        <PipelineTracker
          steps={pipeline}
          title={runTitle || 'AI Production Work'}
          startedAt={runStartedAt}
          endedAt={runEndedAt}
        />
      )}

      {/* Featured Templates */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
            Viral Story Templates
          </h2>
          <span className="text-xs text-zinc-400">Tap to load</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {SHOWCASE_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => {
                setPrompt(preset.prompt);
                setCategory(preset.category);
                setAspectRatio(preset.aspectRatio);
                setDurationPreset(preset.durationSec);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="group text-left rounded-xl overflow-hidden border border-white/10 bg-[#08142a] hover:border-sky-400/50 transition-all flex flex-col"
            >
              <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-[#050e1f]">
                <img
                  src={preset.image}
                  alt={preset.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#08142a] via-black/25 to-transparent" />
                <div className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white">
                  <Play className="w-3 h-3 ml-0.5" />
                </div>
              </div>
              <div className="p-3">
                <div className="text-xs sm:text-sm font-semibold text-white leading-snug">
                  {preset.title}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-400">
                  {preset.aspectRatio} · {preset.durationSec}s
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
