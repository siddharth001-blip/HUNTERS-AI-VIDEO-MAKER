import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Plus,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import { formatTimecode, readFileAsDataUrl } from '../lib/audioUtils';
import {
  SFX_OPTIONS,
  TRANSITION_PRESETS,
  VIDEO_FILTER_PRESETS,
  VIRAL_SUBTITLE_STYLES,
  VOICE_STYLES,
} from '../lib/constants';
import { applyAssistantEditCommand } from '../lib/freeStudioEngine';
import type {
  ApiErrorPayload,
  ExportJob,
  SceneItem,
  SfxKind,
  StudioProject,
  SubtitlePosition,
  TransitionPreset,
  VideoFilterPreset,
  ViralSubtitleStyle,
  VoiceStyle,
} from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

interface VideoEditorProps {
  project: StudioProject | null;
  onUpdateProject: (next: StudioProject) => void;
  onGoCreate: () => void;
}

type InspectorTab = 'edit' | 'subtitles' | 'filters' | 'audio';

export function VideoEditor({ project, onUpdateProject, onGoCreate }: VideoEditorProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string>('');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('subtitles');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);
  const [exportJob, setExportJob] = useState<ExportJob | null>(project?.lastExport || null);

  // Free AI Editing Assistant
  const [assistantCmd, setAssistantCmd] = useState('');
  const [assistantReply, setAssistantReply] = useState<string>(
    'Editing Assistant ready! Bolo ya likho: "viral edit kar do", "horror filter laga do", "beast pop subtitle center me", "speed 1.5x", "music kam karo", ya "export mp4"!'
  );
  const [isListeningCmd, setIsListeningCmd] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const pollRef = useRef<number | null>(null);
  const uploadSceneMediaRef = useRef<HTMLInputElement | null>(null);
  const uploadMusicRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (project && project.scenes.length > 0 && !project.scenes.some((s) => s.id === selectedSceneId)) {
      setSelectedSceneId(project.scenes[0].id);
    }
    setExportJob(project?.lastExport || null);
  }, [project?.id, project?.scenes.length]);

  const totalDuration = useMemo(() => {
    if (!project) return 0;
    return project.scenes.reduce((acc, s) => {
      const sp = Math.max(0.5, Math.min(2, Number(s.speed) || 1));
      return acc + Math.max(2, (Number(s.durationSec) || 5) / sp);
    }, 0);
  }, [project]);

  const activePlaybackScene = useMemo(() => {
    if (!project || project.scenes.length === 0) return null;
    let cursor = 0;
    for (const s of project.scenes) {
      const sp = Math.max(0.5, Math.min(2, Number(s.speed) || 1));
      const dur = Math.max(2, (Number(s.durationSec) || 5) / sp);
      if (playheadSec < cursor + dur) {
        return { scene: s, offsetSec: playheadSec - cursor };
      }
      cursor += dur;
    }
    return { scene: project.scenes[project.scenes.length - 1], offsetSec: 0 };
  }, [project, playheadSec]);

  useEffect(() => {
    if (!isPlaying || !project || totalDuration <= 0) return;
    const id = window.setInterval(() => {
      setPlayheadSec((prev) => {
        if (prev + 0.1 >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 0.1;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying, project, totalDuration]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (!project) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <Film className="w-10 h-10 text-zinc-600 mx-auto" />
        <h2 className="font-display text-2xl font-semibold text-white">No video project open yet</h2>
        <p className="text-sm text-zinc-400">
          Create a free video project first (zero API key needed), then edit with viral CapCut-style subtitles, filters, transitions, voice assistant, and MP4 export!
        </p>
        <button
          onClick={onGoCreate}
          className="btn-shimmer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-sm font-semibold text-white glow-primary"
        >
          <Wand2 className="w-4 h-4" />
          Create Free Video
        </button>
      </div>
    );
  }

  const selectedScene = project.scenes.find((s) => s.id === selectedSceneId) || project.scenes[0];
  const currentSubStyle =
    VIRAL_SUBTITLE_STYLES.find((st) => st.id === (project.subtitleStyle || 'mrbeast_yellow')) ||
    VIRAL_SUBTITLE_STYLES[0];

  const updateScene = (sceneId: string, updater: (scene: SceneItem) => SceneItem) => {
    onUpdateProject({
      ...project,
      scenes: project.scenes.map((s) => (s.id === sceneId ? updater(s) : s)),
    });
  };

  const speakFreeBrowserVoice = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setError('Free browser voice playback is unavailable in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = project.language === 'Hindi' ? 'hi-IN' : 'en-IN';
    utter.rate = selectedScene?.speed || 1;
    window.speechSynthesis.speak(utter);
  };

  const handleExportMp4 = async () => {
    setError(null);
    setBusyKey('export');
    try {
      const { job } = await studioApi.startExportMp4(project);
      setExportJob(job);
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(async () => {
        try {
          const { job: latest } = await studioApi.getExportStatus(job.id);
          setExportJob(latest);
          if (latest.status === 'done' || latest.status === 'failed') {
            if (pollRef.current) window.clearInterval(pollRef.current);
            setBusyKey(null);
            onUpdateProject({ ...project, lastExport: latest });
            if (latest.status === 'failed' && latest.error) setError(latest.error);
          }
        } catch {
          if (pollRef.current) window.clearInterval(pollRef.current);
          setBusyKey(null);
        }
      }, 1400);
    } catch (err) {
      setBusyKey(null);
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Export could not start.');
    }
  };

  const runAssistantCommand = (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    const res = applyAssistantEditCommand(trimmed, project, selectedScene?.id);
    onUpdateProject(res.updatedProject);
    setAssistantReply(res.reply);
    setAssistantCmd('');
    if (res.shouldExport) {
      void handleExportMp4();
    }
  };

  const handleVoiceEditCommand = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Voice editing requires Chrome on Android or Desktop.');
      return;
    }
    const r = new SR();
    r.lang = project.language === 'Hindi' ? 'hi-IN' : 'en-IN';
    setIsListeningCmd(true);
    r.onresult = (e) => {
      const txt = e.results[0]?.[0]?.transcript || '';
      if (txt) runAssistantCommand(txt);
    };
    r.onerror = () => setIsListeningCmd(false);
    r.onend = () => setIsListeningCmd(false);
    r.start();
  };

  const handleUploadSceneMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedScene) return;
    setError(null);
    setBusyKey('upload_scene');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await studioApi.uploadMedia({
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        dataUrl,
      });
      if (res.asset.kind === 'video') {
        updateScene(selectedScene.id, (s) => ({
          ...s,
          videoUrl: res.asset.url,
          imageUrl: undefined,
          mediaSource: 'user_upload',
        }));
      } else if (res.asset.kind === 'image') {
        updateScene(selectedScene.id, (s) => ({
          ...s,
          imageUrl: res.asset.url,
          videoUrl: undefined,
          mediaSource: 'user_upload',
        }));
      } else if (res.asset.kind === 'audio') {
        updateScene(selectedScene.id, (s) => ({ ...s, sfxUrl: res.asset.url }));
      }
      onUpdateProject({
        ...project,
        uploads: [...(project.uploads || []), res.asset],
        scenes: project.scenes.map((s) =>
          s.id === selectedScene.id
            ? res.asset.kind === 'video'
              ? { ...s, videoUrl: res.asset.url, imageUrl: undefined, mediaSource: 'user_upload' }
              : res.asset.kind === 'image'
              ? { ...s, imageUrl: res.asset.url, videoUrl: undefined, mediaSource: 'user_upload' }
              : { ...s, sfxUrl: res.asset.url }
            : s
        ),
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyKey(null);
      if (uploadSceneMediaRef.current) uploadSceneMediaRef.current.value = '';
    }
  };

  const handleUploadMusic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusyKey('upload_music');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await studioApi.uploadMedia({
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        dataUrl,
      });
      onUpdateProject({
        ...project,
        musicTrackUrl: res.asset.url,
        musicSource: 'user_upload',
        uploads: [...(project.uploads || []), res.asset],
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Audio upload failed.');
    } finally {
      setBusyKey(null);
      if (uploadMusicRef.current) uploadMusicRef.current.value = '';
    }
  };

  const handleGenerateSfx = async (scene: SceneItem, kind: SfxKind) => {
    setError(null);
    setBusyKey(`sfx_${scene.id}`);
    try {
      const res = await studioApi.generateSfx({ kind, durationSec: Math.min(12, scene.durationSec) });
      updateScene(scene.id, (s) => ({ ...s, sfx: kind, sfxUrl: res.audioUrl }));
      if (audioElRef.current) {
        audioElRef.current.src = res.audioUrl;
        void audioElRef.current.play().catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SFX generation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateDialogueCloudVoice = async (
    sceneId: string,
    lineId: string,
    text: string,
    voiceStyle: VoiceStyle,
    emotion?: string
  ) => {
    setError(null);
    setBusyKey(`tts_${lineId}`);
    try {
      const res = await studioApi.generateVoice({
        text,
        voiceStyle,
        language: project.language,
        emotion,
      });
      updateScene(sceneId, (s) => ({
        ...s,
        dialogues: s.dialogues.map((d) => (d.id === lineId ? { ...d, audioUrl: res.audioUrl } : d)),
      }));
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Cloud TTS unavailable.');
    } finally {
      setBusyKey(null);
    }
  };

  const moveScene = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.scenes.length) return;
    const copy = [...project.scenes];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateProject({ ...project, scenes: copy.map((s, i) => ({ ...s, index: i + 1 })) });
  };

  const addScene = () => {
    const s: SceneItem = {
      id: `scene_${Date.now()}`,
      index: project.scenes.length + 1,
      title: `Scene ${project.scenes.length + 1}`,
      durationSec: 5,
      environmentPrompt: 'Custom scene',
      cameraAction: 'Smooth zoom',
      videoPrompt: 'New action scene',
      dialogues: [
        {
          id: `dlg_${Date.now()}`,
          characterName: project.characters[0]?.name || 'Hero',
          voiceStyle: 'Male',
          text: 'Naya twist shuru hota hai!',
        },
      ],
      subtitleText: 'Naya twist shuru hota hai!',
      sfx: project.musicPreset || 'cinematic_boom',
      mediaSource: 'none',
      status: 'ready',
      speed: 1,
      filter: project.globalFilter || 'none',
      transition: 'zoom_in',
    };
    onUpdateProject({ ...project, scenes: [...project.scenes, s] });
    setSelectedSceneId(s.id);
  };

  const previewScene = activePlaybackScene?.scene || selectedScene;
  const activeFilterObj =
    VIDEO_FILTER_PRESETS.find((f) => f.id === (previewScene?.filter || project.globalFilter || 'none')) ||
    VIDEO_FILTER_PRESETS[0];

  const transitionClass =
    previewScene?.transition === 'shake' && isPlaying
      ? 'anim-shake'
      : previewScene?.transition === 'glitch' && isPlaying
      ? 'anim-glitch'
      : previewScene?.transition === 'zoom_in' && isPlaying
      ? 'scale-110 transition-transform duration-1000'
      : 'scale-100 transition-transform duration-500';

  const subtitlePosClass =
    project.subtitlePosition === 'top'
      ? 'top-10 bottom-auto'
      : project.subtitlePosition === 'center'
      ? 'top-1/2 -translate-y-1/2 bottom-auto'
      : 'bottom-4';

  const aspectClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[420px] mx-auto'
      : project.aspectRatio === '1:1'
      ? 'aspect-square max-h-[360px] mx-auto'
      : 'aspect-video w-full';

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 pb-24 lg:pb-12 space-y-5">
      <audio ref={audioElRef} className="hidden" />
      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {/* Header + Export */}
      <div className="studio-surface rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
            {project.title}
          </h2>
          <p className="text-[11px] sm:text-xs text-zinc-400 tabular-nums">
            {project.aspectRatio} · {project.language} · {project.scenes.length} scenes · {formatTimecode(totalDuration)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => runAssistantCommand('viral edit kar do')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-amber-200 border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            1-Tap Viral Edit
          </button>
          <button
            type="button"
            onClick={() => void studioApi.downloadSrt(project)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-200 border border-white/15 hover:bg-white/5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            SRT
          </button>
          <button
            type="button"
            disabled={busyKey === 'export'}
            onClick={handleExportMp4}
            className="btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-sky-500 glow-primary whitespace-nowrap disabled:opacity-50"
          >
            {busyKey === 'export' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {exportJob?.progress ?? 0}%
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Export MP4
              </>
            )}
          </button>
        </div>
      </div>

      {/* Export Result */}
      {exportJob && (
        <div
          className={`rounded-xl border px-4 py-3 space-y-2 ${
            exportJob.status === 'done'
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : exportJob.status === 'failed'
              ? 'border-rose-500/40 bg-rose-500/10'
              : 'border-sky-400/40 bg-sky-500/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">
              {exportJob.status === 'done'
                ? 'MP4 ready! Phone mein seedha download karo.'
                : exportJob.status === 'failed'
                ? 'Export failed'
                : exportJob.message}
            </span>
            <span className="font-mono text-zinc-300 tabular-nums">
              {exportJob.progress}%
              {exportJob.fileSizeBytes ? ` · ${(exportJob.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : ''}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all"
              style={{ width: `${Math.max(4, exportJob.progress)}%` }}
            />
          </div>
          {exportJob.status === 'done' && exportJob.outputUrl && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <video src={exportJob.outputUrl} controls className="w-full sm:w-56 rounded-lg border border-white/15 bg-black" />
              <a
                href={exportJob.outputUrl}
                download={`${project.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'hunter_ai_video'}.mp4`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
              >
                <Download className="w-4 h-4" />
                Save MP4 to Phone
              </a>
            </div>
          )}
        </div>
      )}

      {/* AI Editing Assistant (Free — Voice + Text!) */}
      <div className="studio-surface neon-border-blue rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-start gap-2.5 text-xs text-sky-200 leading-relaxed">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <p className="whitespace-pre-line">{assistantReply}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAssistantCommand(assistantCmd);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleVoiceEditCommand}
            aria-label="Speak editing command"
            className={`p-2.5 rounded-lg border shrink-0 transition-colors ${
              isListeningCmd
                ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                : 'border-white/15 bg-[#030712] text-sky-300 hover:bg-white/5'
            }`}
          >
            {isListeningCmd ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={assistantCmd}
            onChange={(e) => setAssistantCmd(e.target.value)}
            placeholder='Editing bolo: "horror filter", "yellow pop subtitle", "speed 1.5x", "shake"...'
            className="flex-1 min-w-0 rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400/70"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Apply
          </button>
        </form>
      </div>

      {/* Preview + Tabbed CapCut Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Preview Player */}
        <div className="lg:col-span-5 studio-surface rounded-xl p-4 space-y-3">
          <div className={`relative rounded-xl overflow-hidden bg-black border border-white/15 ${aspectClass}`}>
            {previewScene?.videoUrl ? (
              <video
                key={previewScene.videoUrl}
                src={previewScene.videoUrl}
                controls
                style={{ filter: activeFilterObj.cssFilter }}
                className={`w-full h-full object-cover ${transitionClass}`}
              />
            ) : previewScene?.imageUrl ? (
              <img
                key={previewScene.id}
                src={previewScene.imageUrl}
                alt={previewScene.title}
                referrerPolicy="no-referrer"
                style={{ filter: activeFilterObj.cssFilter }}
                className={`w-full h-full object-cover ${transitionClass}`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#121225] to-[#040b18]">
                <ImageIcon className="w-8 h-8 text-zinc-600 mb-2" />
                <span className="text-xs text-zinc-400">Upload photo or video for this scene</span>
              </div>
            )}

            {/* Sticker / Top Text Overlay */}
            {previewScene?.textOverlay && (
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-amber-400 text-black font-display font-extrabold text-[11px] tracking-wide shadow-lg">
                {previewScene.textOverlay}
              </div>
            )}

            {/* Live Viral CapCut Subtitle Overlay */}
            {previewScene?.subtitleText && (
              <div className={`absolute inset-x-3 flex justify-center pointer-events-none ${subtitlePosClass}`}>
                <div
                  key={`${previewScene.id}-${project.subtitleStyle}`}
                  className={`anim-caption-pop text-center max-w-[92%] ${currentSubStyle.containerClass}`}
                  style={{ transform: `scale(${project.subtitleScale || 1})` }}
                >
                  <p className={`text-sm sm:text-base leading-tight ${currentSubStyle.textClass}`}>
                    {project.subtitleUppercase ? previewScene.subtitleText.toUpperCase() : previewScene.subtitleText}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Playback Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="w-9 h-9 rounded-lg bg-blue-600/30 border border-sky-500/50 flex items-center justify-center text-white shrink-0"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, totalDuration)}
              step={0.1}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="flex-1 accent-sky-400"
            />
            <span className="font-mono text-xs text-zinc-300 tabular-nums shrink-0">
              {formatTimecode(playheadSec)} / {formatTimecode(totalDuration)}
            </span>
          </div>

          {/* Quick Ratio Bar */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1">
              {(['9:16', '16:9', '1:1'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateProject({ ...project, aspectRatio: r })}
                  className={`px-2.5 py-1 rounded text-xs font-mono ${
                    project.aspectRatio === r ? 'bg-sky-600 text-white' : 'bg-white/5 text-zinc-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => uploadSceneMediaRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-sky-500/15 text-xs font-medium text-sky-100 hover:bg-sky-500/25"
            >
              <Upload className="w-3.5 h-3.5" />
              {busyKey === 'upload_scene' ? 'Uploading...' : 'Replace Media'}
            </button>
            <input
              ref={uploadSceneMediaRef}
              type="file"
              accept="image/*,video/*,audio/*"
              className="hidden"
              onChange={handleUploadSceneMedia}
            />
          </div>
        </div>

        {/* Right: CapCut Tool Tabs */}
        {selectedScene && (
          <div className="lg:col-span-7 studio-surface rounded-xl overflow-hidden">
            <div className="flex border-b border-white/10 overflow-x-auto">
              {[
                { id: 'subtitles' as const, label: 'Viral Subtitles', icon: Type },
                { id: 'filters' as const, label: 'Filters & FX', icon: Sliders },
                { id: 'edit' as const, label: 'Scene & Text', icon: Film },
                { id: 'audio' as const, label: 'Voice & Music', icon: Music },
              ].map((t) => {
                const Icon = t.icon;
                const active = inspectorTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectorTab(t.id)}
                    className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-sky-400 text-white bg-sky-500/10'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {inspectorTab === 'subtitles' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-zinc-300">
                      Caption Text (Scene {selectedScene.index})
                    </label>
                    <input
                      type="text"
                      value={selectedScene.subtitleText}
                      onChange={(e) =>
                        updateScene(selectedScene.id, (s) => ({ ...s, subtitleText: e.target.value }))
                      }
                      className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-sm text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-zinc-300">
                      Viral CapCut Subtitle Styles
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {VIRAL_SUBTITLE_STYLES.map((st) => {
                        const active = (project.subtitleStyle || 'mrbeast_yellow') === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              onUpdateProject({ ...project, subtitleStyle: st.id as ViralSubtitleStyle })
                            }
                            className={`rounded-xl border p-2.5 text-center space-y-1.5 transition-all ${
                              active
                                ? 'border-sky-400 bg-sky-500/15'
                                : 'border-white/10 bg-[#040b18] hover:border-white/25'
                            }`}
                          >
                            <div className="h-8 flex items-center justify-center overflow-hidden">
                              <span className={`text-[10px] leading-none truncate ${st.containerClass} ${st.textClass}`}>
                                {st.preview}
                              </span>
                            </div>
                            <div className="text-[11px] font-medium text-zinc-300">{st.label}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10">
                    <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(project.subtitleUppercase)}
                        onChange={(e) =>
                          onUpdateProject({ ...project, subtitleUppercase: e.target.checked })
                        }
                      />
                      UPPERCASE Text
                    </label>
                    <select
                      value={project.subtitlePosition || 'bottom'}
                      onChange={(e) =>
                        onUpdateProject({
                          ...project,
                          subtitlePosition: e.target.value as SubtitlePosition,
                        })
                      }
                      className="rounded-lg bg-[#030712] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="bottom">Position: Bottom</option>
                      <option value="center">Position: Center</option>
                      <option value="top">Position: Top</option>
                    </select>
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      <span>Size</span>
                      <input
                        type="range"
                        min={0.75}
                        max={1.4}
                        step={0.05}
                        value={project.subtitleScale || 1}
                        onChange={(e) =>
                          onUpdateProject({ ...project, subtitleScale: Number(e.target.value) })
                        }
                        className="flex-1 accent-sky-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === 'filters' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-zinc-300">Color Filter Preset</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {VIDEO_FILTER_PRESETS.map((f) => {
                        const active = (selectedScene.filter || project.globalFilter || 'none') === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              updateScene(selectedScene.id, (s) => ({
                                ...s,
                                filter: f.id as VideoFilterPreset,
                              }))
                            }
                            className={`rounded-lg border p-2 text-xs font-medium transition-colors ${
                              active
                                ? 'border-sky-400 bg-sky-500/20 text-white'
                                : 'border-white/10 bg-[#040b18] text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="text-xs font-semibold text-zinc-300">Transition / Motion FX</div>
                    <div className="flex flex-wrap gap-2">
                      {TRANSITION_PRESETS.map((tr) => {
                        const active = (selectedScene.transition || 'cut') === tr.id;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() =>
                              updateScene(selectedScene.id, (s) => ({
                                ...s,
                                transition: tr.id as TransitionPreset,
                              }))
                            }
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              active
                                ? 'border-cyan-400 bg-blue-600/30 text-white'
                                : 'border-white/10 bg-[#040b18] text-zinc-300'
                            }`}
                          >
                            {tr.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-zinc-300">
                        <span>Speed</span>
                        <span className="font-mono text-sky-400">{(selectedScene.speed || 1).toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.1}
                        value={selectedScene.speed || 1}
                        onChange={(e) =>
                          updateScene(selectedScene.id, (s) => ({ ...s, speed: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-300">Apply Filter To All Scenes</label>
                      <button
                        type="button"
                        onClick={() => {
                          const flt = selectedScene.filter || project.globalFilter || 'none';
                          onUpdateProject({
                            ...project,
                            globalFilter: flt,
                            scenes: project.scenes.map((s) => ({ ...s, filter: flt })),
                          });
                        }}
                        className="w-full py-1.5 rounded-lg border border-white/15 text-xs font-medium text-zinc-200 hover:bg-white/5"
                      >
                        Apply &ldquo;{activeFilterObj.label}&rdquo; Everywhere
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === 'edit' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs text-zinc-400">Scene Title</label>
                      <input
                        type="text"
                        value={selectedScene.title}
                        onChange={(e) =>
                          updateScene(selectedScene.id, (s) => ({ ...s, title: e.target.value }))
                        }
                        className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-400">Duration (sec)</label>
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={selectedScene.durationSec}
                        onChange={(e) =>
                          updateScene(selectedScene.id, (s) => ({
                            ...s,
                            durationSec: Math.max(2, Math.min(30, Number(e.target.value) || 5)),
                          }))
                        }
                        className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-sm font-mono text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-zinc-400">Top Sticker / Text Overlay (e.g. PART 1, WAIT FOR IT)</label>
                    <input
                      type="text"
                      value={selectedScene.textOverlay || ''}
                      placeholder="Optional sticker text..."
                      onChange={(e) =>
                        updateScene(selectedScene.id, (s) => ({ ...s, textOverlay: e.target.value }))
                      }
                      className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              )}

              {inspectorTab === 'audio' && (
                <div className="space-y-4">
                  {/* Music Upload + Synth */}
                  <div className="rounded-lg border border-white/10 bg-[#040b18] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">Background Music</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => uploadMusicRef.current?.click()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-400/40 bg-sky-500/15 text-xs text-sky-100"
                        >
                          <Upload className="w-3 h-3" />
                          Upload MP3/WAV
                        </button>
                        <input
                          ref={uploadMusicRef}
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={handleUploadMusic}
                        />
                        <button
                          type="button"
                          onClick={() => handleGenerateSfx(selectedScene, project.musicPreset)}
                          className="px-2.5 py-1 rounded border border-white/15 text-xs text-zinc-200 hover:bg-white/5"
                        >
                          Free SFX
                        </button>
                      </div>
                    </div>
                    <select
                      value={selectedScene.sfx}
                      onChange={(e) =>
                        updateScene(selectedScene.id, (s) => ({ ...s, sfx: e.target.value as SfxKind }))
                      }
                      className="w-full rounded bg-[#091730] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    >
                      {SFX_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label} — {o.description}
                        </option>
                      ))}
                    </select>
                    {project.musicTrackUrl && (
                      <audio src={project.musicTrackUrl} controls className="w-full h-8" />
                    )}
                  </div>

                  {/* Dialogues + Free Browser Voice Preview */}
                  <div className="space-y-2.5">
                    {selectedScene.dialogues.map((line) => (
                      <div key={line.id} className="rounded-lg border border-white/10 bg-[#040b18] p-3 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            value={line.characterName}
                            onChange={(e) =>
                              updateScene(selectedScene.id, (s) => ({
                                ...s,
                                dialogues: s.dialogues.map((d) =>
                                  d.id === line.id ? { ...d, characterName: e.target.value } : d
                                ),
                              }))
                            }
                            className="w-28 rounded bg-[#091730] border border-white/10 px-2 py-1 text-xs font-semibold text-white"
                          />
                          <select
                            value={line.voiceStyle}
                            onChange={(e) =>
                              updateScene(selectedScene.id, (s) => ({
                                ...s,
                                dialogues: s.dialogues.map((d) =>
                                  d.id === line.id ? { ...d, voiceStyle: e.target.value as VoiceStyle } : d
                                ),
                              }))
                            }
                            className="rounded bg-[#091730] border border-white/10 px-2 py-1 text-xs text-zinc-200"
                          >
                            {VOICE_STYLES.map((vs) => (
                              <option key={vs} value={vs}>{vs}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => speakFreeBrowserVoice(line.text)}
                            className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/25 border border-emerald-500/40 text-xs text-emerald-100"
                          >
                            <Volume2 className="w-3 h-3" />
                            Free Voice
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `tts_${line.id}`}
                            onClick={() =>
                              handleGenerateDialogueCloudVoice(
                                selectedScene.id,
                                line.id,
                                line.text,
                                line.voiceStyle,
                                line.emotion
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/15 text-[11px] text-zinc-300"
                          >
                            {busyKey === `tts_${line.id}` ? '...' : 'Cloud TTS'}
                          </button>
                        </div>
                        <input
                          value={line.text}
                          onChange={(e) =>
                            updateScene(selectedScene.id, (s) => ({
                              ...s,
                              dialogues: s.dialogues.map((d) =>
                                d.id === line.id ? { ...d, text: e.target.value } : d
                              ),
                            }))
                          }
                          className="w-full rounded bg-[#091730] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                        />
                        {line.audioUrl && <audio src={line.audioUrl} controls className="w-full h-7" />}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Timeline */}
      <section className="studio-surface rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">Timeline Scenes</h3>
          <button
            type="button"
            onClick={addScene}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-zinc-200 hover:bg-white/5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Scene
          </button>
        </div>

        <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
          {project.scenes.map((scene, idx) => {
            const active = selectedScene?.id === scene.id;
            return (
              <div
                key={scene.id}
                onClick={() => setSelectedSceneId(scene.id)}
                className={`w-48 shrink-0 rounded-xl border p-2 cursor-pointer flex flex-col justify-between gap-2 ${
                  active ? 'border-sky-400 bg-sky-500/10' : 'border-white/10 bg-[#050c1b]'
                }`}
              >
                <div className="relative h-20 rounded-lg overflow-hidden bg-[#0b1a36]">
                  {scene.imageUrl ? (
                    <img
                      src={scene.imageUrl}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-500">
                      <Film className="w-5 h-5" />
                    </div>
                  )}
                  <span className="absolute top-1 left-1 bg-black/75 px-1.5 py-0.5 rounded font-mono text-[10px] text-white tabular-nums">
                    {idx + 1} · {scene.durationSec}s · {(scene.speed || 1).toFixed(1)}x
                  </span>
                </div>
                <div className="text-xs font-semibold text-white truncate">{scene.title}</div>
                <div className="flex items-center justify-between pt-1 border-t border-white/10">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveScene(idx, -1);
                      }}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5 -rotate-90" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === project.scenes.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveScene(idx, 1);
                      }}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5 -rotate-90" />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={project.scenes.length <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateProject({
                        ...project,
                        scenes: project.scenes.filter((s) => s.id !== scene.id).map((s, i) => ({ ...s, index: i + 1 })),
                      });
                    }}
                    className="p-1 text-zinc-500 hover:text-rose-400 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
