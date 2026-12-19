import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Loader2,
  Mic,
  MicOff,
  Play,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AI_MODEL_CATALOG,
  ASPECT_RATIO_VIDEO_OPTIONS,
  LANGUAGE_OPTIONS,
  QUALITY_OPTIONS,
  REAL_REEL_PRESETS,
} from '../lib/constants';
import type {
  ApiErrorPayload,
  AspectRatioVideo,
  LanguageOption,
  PipelineStepState,
  SfxKind,
  StudioProject,
  VideoQuality,
} from '../types/studio';
import { ErrorBanner } from './ErrorBanner';
import { PipelineTracker } from './PipelineTracker';

export interface RealReelOptions {
  prompt: string;
  category: string;
  durationSec: number;
  language: LanguageOption;
  aspectRatio: AspectRatioVideo;
  quality: VideoQuality;
  tryCloudGemini: boolean;
  tryCloudOmniVideo: boolean;
  sfxPreset?: SfxKind;
  presetArt?: string;
}

interface RealReelsStudioProps {
  isGenerating: boolean;
  pipeline: PipelineStepState[] | null;
  error: ApiErrorPayload | string | null;
  onDismissError: () => void;
  activeProject: StudioProject | null;
  onGenerateRealReel: (options: RealReelOptions) => void;
  onOpenEditor: () => void;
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

export function RealReelsStudio({
  isGenerating,
  pipeline,
  error,
  onDismissError,
  activeProject,
  onGenerateRealReel,
  onOpenEditor,
  runTitle,
  runStartedAt,
  runEndedAt,
}: RealReelsStudioProps) {
  const [prompt, setPrompt] = useState(REAL_REEL_PRESETS[0].prompt);
  const [category, setCategory] = useState(REAL_REEL_PRESETS[0].category);
  const [selectedSfx, setSelectedSfx] = useState<SfxKind>(REAL_REEL_PRESETS[0].defaultSfx);
  const [presetArt, setPresetArt] = useState<string | undefined>(REAL_REEL_PRESETS[0].image);
  const [selectedEngineId, setSelectedEngineId] = useState<string>('gemini-helium');
  const [durationSec, setDurationSec] = useState<number>(30);
  const [language, setLanguage] = useState<LanguageOption>('Hinglish');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioVideo>('9:16');
  const [quality, setQuality] = useState<VideoQuality>('1080p');
  const [isDictating, setIsDictating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);

  const selectedEngine =
    AI_MODEL_CATALOG.find((m) => m.id === selectedEngineId) || AI_MODEL_CATALOG[0];

  const toggleMic = () => {
    if (isDictating) {
      recogRef.current?.stop();
      setIsDictating(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    const recog = new SR();
    recog.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    recog.continuous = false;
    recog.interimResults = false;
    recog.onresult = (event) => {
      const txt = event.results[event.results.length - 1]?.[0]?.transcript || '';
      if (txt.trim()) setPrompt(txt.trim());
    };
    recog.onerror = () => setIsDictating(false);
    recog.onend = () => setIsDictating(false);
    recogRef.current = recog;
    setIsDictating(true);
    recog.start();
  };

  const copyPrompt = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    onGenerateRealReel({
      prompt: prompt.trim(),
      category,
      durationSec,
      language,
      aspectRatio,
      quality,
      tryCloudGemini: selectedEngine.family === 'Gemini' || selectedEngine.family === 'Omni',
      tryCloudOmniVideo: selectedEngine.id === 'gemini-omni-1.2-flash',
      sfxPreset: selectedSfx,
      presetArt,
    });
  };

  const hasMultiEnginePrompts = Boolean(
    activeProject?.scenes?.some((s) => s.klingPrompt || s.gptPrompt || s.videoPrompt)
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-12 space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-sky-400" />
            Real AI 3D Reels
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Aloo Baigan, Talking Food & 4K 3D Reels — ek prompt mein sound, voice, music aur edit ready.
          </p>
        </div>
        {activeProject && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-400/40 bg-sky-500/10 text-xs font-semibold text-sky-200 hover:bg-sky-500/20"
          >
            <Film className="w-3.5 h-3.5" />
            Open Editor
          </button>
        )}
      </div>

      <ErrorBanner error={error} onDismiss={onDismissError} />

      {/* Simple Viral 3D Templates */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {REAL_REEL_PRESETS.map((preset) => {
          const active = prompt === preset.prompt;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPrompt(preset.prompt);
                setCategory(preset.category);
                setSelectedSfx(preset.defaultSfx);
                setPresetArt(preset.image);
              }}
              className={`group text-left rounded-xl overflow-hidden border transition-all bg-[#08142a] ${
                active ? 'border-sky-400 shadow-[0_0_20px_-8px_rgba(56,189,248,0.9)]' : 'border-white/10 hover:border-cyan-400/50'
              }`}
            >
              <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-black">
                <img
                  src={preset.image}
                  alt={preset.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#08142a] via-black/15 to-transparent" />
                <div className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/65 border border-white/25 flex items-center justify-center text-white">
                  <Play className="w-3 h-3 ml-0.5" />
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-xs font-bold text-white leading-snug truncate">
                  {preset.title}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Simple One-Prompt Form + Unified AI Version Picker */}
      <form onSubmit={handleSubmit} className="studio-surface neon-border rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="reel-prompt" className="font-display text-base font-semibold text-white">
            Prompt ya Idea
          </label>
          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              isDictating
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                : 'border-sky-400/40 bg-sky-500/10 text-sky-200'
            }`}
          >
            {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {isDictating ? 'Stop' : 'Mic'}
          </button>
        </div>

        <textarea
          id="reel-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Example: Funny 3D Aloo aur Baigan ki comedy fight..."
          className="w-full rounded-xl bg-[#030712] border border-white/15 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400/70 resize-y"
        />

        {/* Single Clean AI Engine & Version Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="engine-select" className="text-xs text-zinc-400 flex items-center justify-between gap-2">
              <span>AI Model & Version (Gemini · Omni · Claude · GPT · Kling · Free)</span>
              <span
                className={`text-[11px] font-medium ${
                  selectedEngine.availability === 'free_builtin'
                    ? 'text-emerald-400'
                    : selectedEngine.availability === 'server_api'
                      ? 'text-sky-400'
                      : 'text-amber-300'
                }`}
              >
                {selectedEngine.note}
              </span>
            </label>
            <select
              id="engine-select"
              value={selectedEngineId}
              onChange={(e) => setSelectedEngineId(e.target.value)}
              className="w-full rounded-lg bg-[#030712] border border-sky-500/40 px-3 py-2.5 text-xs sm:text-sm text-white font-medium"
            >
              {AI_MODEL_CATALOG.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.family}] {m.label} — {m.bestFor}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Quality</label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as VideoQuality)}
                className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
              >
                {QUALITY_OPTIONS.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioVideo)}
                className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
              >
                {ASPECT_RATIO_VIDEO_OPTIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageOption)}
                className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Length</label>
              <select
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
              >
                <option value={15}>15 sec</option>
                <option value={30}>30 sec</option>
                <option value={60}>60 sec</option>
              </select>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isGenerating || !prompt.trim()}
          className="btn-shimmer w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 text-sm font-bold text-white glow-primary disabled:opacity-50"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Creating Video + Sound + Edit...
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              Create 3D Reel (Auto Sound & Edit)
            </>
          )}
        </button>

        <p className="text-[11px] text-zinc-400 text-center">
          Gemini & Omni server APIs run live where supported (free local fallback on quota limits). Claude, GPT/Sora & Kling AI generate copy-ready prompt packs — their direct cloud APIs require paid external keys.
        </p>
      </form>

      {pipeline && (
        <PipelineTracker
          steps={pipeline}
          title={runTitle || '3D Reel AI Work'}
          startedAt={runStartedAt}
          endedAt={runEndedAt}
        />
      )}

      {/* Compact Multi-Engine Prompt Pack (Claude / GPT / Kling / Omni) */}
      {hasMultiEnginePrompts && activeProject && (
        <section className="studio-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Ready Prompt Pack — “{activeProject.title}”
            </h2>
            <button
              type="button"
              onClick={onOpenEditor}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-sky-500 text-xs font-semibold text-white"
            >
              <Film className="w-3.5 h-3.5" />
              Edit & Download MP4
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeProject.scenes.map((scene) => {
              const claudeText = `[CLAUDE OPUS / SONNET SCRIPT] Rewrite scene ${scene.index} ("${scene.title}") for maximum retention in ${activeProject.language}. Hook dialogue: "${scene.subtitleText}". Add punchy comedic timing, pause cues, and cliffhanger energy.`;
              return (
                <div key={scene.id} className="rounded-xl bg-[#030712] border border-white/10 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-white">
                    Scene {scene.index}: {scene.title}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {scene.klingPrompt && (
                      <button
                        type="button"
                        onClick={() => void copyPrompt(`kling_${scene.id}`, scene.klingPrompt || '')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 text-[11px] font-medium text-sky-200"
                      >
                        {copiedKey === `kling_${scene.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        Copy Kling
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyPrompt(`omni_${scene.id}`, scene.videoPrompt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 text-[11px] font-medium text-sky-200"
                    >
                      {copiedKey === `omni_${scene.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy Omni
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPrompt(`gpt_${scene.id}`, scene.gptPrompt || scene.videoPrompt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-[11px] font-medium text-amber-200"
                    >
                      {copiedKey === `gpt_${scene.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy GPT
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPrompt(`claude_${scene.id}`, claudeText)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-[11px] font-medium text-emerald-200"
                    >
                      {copiedKey === `claude_${scene.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy Claude
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed line-clamp-2">
                    {scene.subtitleText}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
