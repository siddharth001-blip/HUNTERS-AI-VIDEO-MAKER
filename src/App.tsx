import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityDrawer } from './components/ActivityDrawer';
import { CharactersView } from './components/CharactersView';
import { LibrarySearchView } from './components/LibrarySearchView';
import { LiveVoiceDirector } from './components/LiveVoiceDirector';
import { RealReelsStudio, type RealReelOptions } from './components/RealReelsStudio';
import { ResearchLabView } from './components/ResearchLabView';
import { Sidebar } from './components/Sidebar';
import { SocialPackageView } from './components/SocialPackageView';
import { StudioChatView } from './components/StudioChatView';
import { StudioHome, type GenerationOptions } from './components/StudioHome';
import { TopBar } from './components/TopBar';
import { VideoEditor } from './components/VideoEditor';
import { studioApi, StudioApiError } from './lib/api';
import { PIPELINE_TEMPLATE_LABELS } from './lib/constants';
import { buildFreeAutoProject, buildFreeRealReelProject } from './lib/freeStudioEngine';
import type {
  AIWorkRun,
  ApiErrorPayload,
  CharacterProfile,
  PipelineStepState,
  SceneItem,
  StudioProject,
  StudioView,
} from './types/studio';

const WORK_RUNS_STORAGE_KEY = 'hunter_ai_work_runs';
const MAX_SAVED_WORK_RUNS = 20;

function loadSavedWorkRuns(): AIWorkRun[] {
  try {
    const raw = window.localStorage.getItem(WORK_RUNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_SAVED_WORK_RUNS).map((run: AIWorkRun) =>
      run && run.status === 'running'
        ? { ...run, status: 'done', endedAt: run.endedAt ?? Date.now() }
        : run
    );
  } catch {
    return [];
  }
}

function createInitialPipeline(): PipelineStepState[] {
  return PIPELINE_TEMPLATE_LABELS.map((label, idx) => ({
    step: idx + 1,
    label,
    status: 'pending',
  }));
}

export default function App() {
  const [activeView, setActiveView] = useState<StudioView>('generator');
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineStepState[] | null>(null);
  const [workRuns, setWorkRuns] = useState<AIWorkRun[]>(() => loadSavedWorkRuns());
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const stepStartTimesRef = useRef<Record<number, number>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(
        WORK_RUNS_STORAGE_KEY,
        JSON.stringify(workRuns.slice(0, MAX_SAVED_WORK_RUNS))
      );
    } catch {
      // ignore storage quota errors
    }
  }, [workRuns]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await studioApi.listProjects();
        setProjects(res.projects);
        if (res.projects.length > 0) {
          setActiveProject(res.projects[0]);
        }
      } catch {
        // leave empty cleanly
      }
    })();
  }, []);

  const persistProject = useCallback((project: StudioProject) => {
    setActiveProject(project);
    setProjects((prev) => {
      const idx = prev.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = project;
        return copy;
      }
      return [project, ...prev];
    });
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void studioApi.saveProject(project).catch(() => {});
    }, 350);
  }, []);

  const startWorkRun = (title: string, source: AIWorkRun['source']): string => {
    const id = `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const initialSteps = createInitialPipeline();
    const cleanTitle = title.trim().slice(0, 68) || 'AI Video Generation';
    const newRun: AIWorkRun = {
      id,
      title: cleanTitle,
      source,
      startedAt: Date.now(),
      status: 'running',
      steps: initialSteps,
    };
    activeRunIdRef.current = id;
    stepStartTimesRef.current = {};
    setPipeline(initialSteps);
    setWorkRuns((prev) => [newRun, ...prev].slice(0, MAX_SAVED_WORK_RUNS));
    return id;
  };

  const finishWorkRun = (runId: string, status: 'done' | 'error') => {
    const endedAt = Date.now();
    setWorkRuns((prev) =>
      prev.map((run) => (run.id === runId ? { ...run, status, endedAt } : run))
    );
    if (activeRunIdRef.current === runId) {
      activeRunIdRef.current = null;
    }
  };

  const setStepStatus = (
    stepNum: number,
    status: PipelineStepState['status'],
    detail?: string,
    targetRunId?: string
  ) => {
    const now = Date.now();
    let durationMs: number | undefined;
    if (status === 'running') {
      stepStartTimesRef.current[stepNum] = now;
    } else if (status === 'done' || status === 'limited' || status === 'error') {
      const started = stepStartTimesRef.current[stepNum];
      if (started !== undefined) {
        durationMs = Math.max(1, now - started);
        delete stepStartTimesRef.current[stepNum];
      }
    }

    const applyUpdate = (steps: PipelineStepState[]) =>
      steps.map((s) =>
        s.step === stepNum
          ? { ...s, status, detail, ...(durationMs !== undefined ? { durationMs } : {}) }
          : s
      );

    setPipeline((prev) => (prev ? applyUpdate(prev) : prev));

    const runId = targetRunId ?? activeRunIdRef.current;
    if (runId) {
      setWorkRuns((prev) =>
        prev.map((run) =>
          run.id === runId ? { ...run, steps: applyUpdate(run.steps) } : run
        )
      );
    }
  };

  const handleGenerate = async (options: GenerationOptions) => {
    setError(null);
    setIsGenerating(true);
    const runId = startWorkRun(
      options.prompt || `${options.category} Video`,
      'create'
    );
    let runStatus: 'done' | 'error' = 'done';

    const mark = (step: number, status: PipelineStepState['status'], detail?: string) => {
      setStepStatus(step, status, detail, runId);
    };

    try {
      // === 100% FREE INSTANT MODE (No API Key, No Login!) ===
      if (options.mode === 'free_instant') {
        mark(1, 'running', 'Understanding your idea locally...');
        const freeProj = buildFreeAutoProject({
          prompt: options.prompt,
          category: options.category,
          durationSec: options.durationSec,
          language: options.language,
          aspectRatio: options.aspectRatio,
          quality: options.quality,
          uploads: options.uploads,
        });

        mark(1, 'done', `Format: ${options.category.replace(/^Roblox\s+/i, '')} · ${options.aspectRatio} · ${options.language}`);
        mark(2, 'done', `${freeProj.title} (Free Local Engine)`);
        mark(3, 'done', `${freeProj.scenes.length} viral dialogue scenes generated.`);
        mark(4, 'done', `${freeProj.characters.length} character sheets ready (upload photos anytime).`);
        mark(5, 'done', options.uploads.some((u) => u.kind === 'image')
          ? 'Attached your uploaded photos into scenes.'
          : 'Loaded high-contrast studio artwork frames.');
        mark(6, 'done', options.uploads.some((u) => u.kind === 'video')
          ? 'Attached your uploaded video clips to timeline.'
          : 'Animated Ken Burns motion ready in editor & FFmpeg.');
        mark(7, 'done', 'Free Browser Voice TTS ready inside CapCut Editor.');

        mark(8, 'running', 'Generating free royalty-free WAV SFX...');
        try {
          const sfxRes = await studioApi.generateSfx({
            kind: freeProj.scenes[0]?.sfx || freeProj.musicPreset,
            durationSec: 6,
          });
          freeProj.scenes = freeProj.scenes.map((s, idx) =>
            idx === 0 ? { ...s, sfxUrl: sfxRes.audioUrl } : s
          );
          mark(8, 'done', 'Original WAV sound effect synthesized.');
        } catch {
          mark(8, 'limited', 'SFX will be generated during MP4 export.');
        }

        if (!freeProj.musicTrackUrl) {
          mark(9, 'running', 'Generating ambient WAV music bed...');
          try {
            const bgRes = await studioApi.generateSfx({
              kind: freeProj.musicPreset,
              durationSec: Math.min(24, Math.max(8, options.durationSec)),
            });
            freeProj.musicTrackUrl = bgRes.audioUrl;
            freeProj.musicSource = 'procedural_wav';
            mark(9, 'done', 'Royalty-free procedural music bed attached.');
          } catch {
            mark(9, 'limited', 'Upload MP3/WAV anytime in Editor.');
          }
        } else {
          mark(9, 'done', 'Attached your uploaded music track.');
        }

        mark(10, 'done', `Viral CapCut subtitle style (${freeProj.subtitleStyle}) applied.`);
        mark(11, 'done', `Auto-edited with ${freeProj.globalFilter} filter, transitions & speed.`);
        mark(12, 'done', 'Opening CapCut Editor — tap Export MP4 to save to phone!');

        const saved = await studioApi.saveProject(freeProj);
        setActiveProject(saved.project);
        setProjects((prev) => [saved.project, ...prev.filter((p) => p.id !== saved.project.id)]);
        setActiveView('editor');
        return;
      }

      // === OPTIONAL CLOUD GEMINI AI MODE ===
      mark(1, 'running', 'Analyzing idea, genre, pacing, and language...');
      mark(
        2,
        'running',
        options.useHighThinking
          ? 'Designing story with Gemini 4 Carbon (High Thinking)...'
          : 'Writing story & dialogues with Gemini Helium...'
      );

      const storyRes = await studioApi.generateStory({
        prompt: options.prompt,
        category: options.category,
        durationSec: options.durationSec,
        language: options.language,
        aspectRatio: options.aspectRatio,
        quality: options.quality,
        useHighThinking: options.useHighThinking,
      });

      const bp = storyRes.blueprint;
      mark(1, 'done', `Format: ${options.category.replace(/^Roblox\s+/i, '')} · ${options.aspectRatio} · ${options.language}`);
      mark(2, 'done', `${bp.title} (${storyRes.usedModel})`);
      mark(3, 'done', `${bp.scenes.length} scenes scripted with dialogue lines.`);

      const now = new Date().toISOString();
      const imageUploads = (options.uploads || []).filter((u) => u.kind === 'image');
      const videoUploads = (options.uploads || []).filter((u) => u.kind === 'video');
      const audioUploads = (options.uploads || []).filter((u) => u.kind === 'audio');

      const characters: CharacterProfile[] = (bp.characters || []).map((c, idx) => ({
        id: `char_${Date.now()}_${idx}`,
        ...c,
        imageUrl: imageUploads[idx]?.url,
      }));

      let scenes: SceneItem[] = (bp.scenes || []).map((s, idx) => {
        const upVid = videoUploads[idx];
        const upImg = imageUploads[idx];
        return {
          id: `scene_${Date.now()}_${idx}`,
          index: idx + 1,
          title: s.title,
          durationSec: Math.max(3, Math.min(30, Number(s.durationSec) || 5)),
          environmentPrompt: s.environmentPrompt,
          cameraAction: s.cameraAction,
          videoPrompt: s.videoPrompt,
          subtitleText: s.subtitleText,
          sfx: s.sfx || bp.musicPreset || 'horror_ambience',
          dialogues: (s.dialogues || []).map((d, dIdx) => ({
            id: `dlg_${Date.now()}_${idx}_${dIdx}`,
            characterName: d.characterName,
            voiceStyle: d.voiceStyle,
            text: d.text,
            emotion: d.emotion,
          })),
          videoUrl: upVid?.url,
          imageUrl: upVid ? undefined : upImg?.url,
          mediaSource: upVid || upImg ? 'user_upload' : 'none',
          status: upVid || upImg ? 'ready' : 'idle',
          filter: 'none',
          transition: idx === 0 ? 'zoom_in' : 'cut',
          speed: 1,
        };
      });

      mark(4, 'done', `${characters.length} blocky 3D character sheets structured.`);

      if (options.autoGenerateImages && scenes.length > 0) {
        mark(5, 'running', 'Rendering scene frames with Nano Banana 3...');
        let createdImages = 0;
        let lastImgErr = '';
        for (let i = 0; i < Math.min(scenes.length, 3); i++) {
          if (scenes[i].videoUrl || scenes[i].imageUrl) continue;
          try {
            const imgRes = await studioApi.generateImage({
              prompt: `${scenes[i].environmentPrompt}. ${scenes[i].cameraAction}. Blocky 3D game animation style, crisp lighting, consistent characters, no text.`,
              aspectRatio: options.aspectRatio,
              imageSize: '1K',
              prefix: `scene_${i + 1}`,
            });
            scenes[i] = { ...scenes[i], imageUrl: imgRes.imageUrl, mediaSource: 'generated_image', status: 'ready' };
            createdImages++;
          } catch (imgErr) {
            lastImgErr = imgErr instanceof StudioApiError ? imgErr.payload.error : 'Image generation unavailable.';
            break;
          }
        }
        if (createdImages > 0) {
          mark(5, 'done', `Generated ${createdImages} scene frame(s).`);
        } else {
          mark(5, 'limited', `${lastImgErr || 'Paid key required for Nano Banana 3.'} You can upload photos or use Free Mode.`);
        }
      } else {
        mark(5, 'limited', 'Skipped automatic image rendering. Upload photos or render frames in Editor.');
      }

      if (options.autoGenerateVideos && scenes.length > 0) {
        mark(6, 'running', 'Generating opening clip with Omni Flash...');
        try {
          const vidRes = await studioApi.generateVideo({
            prompt: `${scenes[0].videoPrompt}. ${scenes[0].environmentPrompt}. Blocky 3D game animation style.`,
            aspectRatio: options.aspectRatio === '16:9' ? '16:9' : '9:16',
            durationSec: Math.max(3, Math.min(10, scenes[0].durationSec)),
            resolution: '720p',
          });
          scenes[0] = { ...scenes[0], videoUrl: vidRes.videoUrl, mediaSource: 'omni_video', status: 'ready' };
          mark(6, 'done', 'Opening AI video clip generated (Omni Flash).');
        } catch (vidErr) {
          const msg = vidErr instanceof StudioApiError ? vidErr.payload.error : 'Video model unavailable.';
          mark(6, 'limited', `${msg} Storyboard frames are never mislabeled as AI video.`);
        }
      } else {
        mark(6, 'limited', 'Auto AI video disabled (Omni Flash requires paid key).');
      }

      if (options.autoGenerateVoices && scenes.length > 0) {
        mark(7, 'running', `Generating ${options.language} character voices...`);
        let voiceCount = 0;
        let lastTtsErr = '';
        for (let i = 0; i < Math.min(scenes.length, 2); i++) {
          const firstLine = scenes[i].dialogues[0];
          if (!firstLine?.text?.trim()) continue;
          try {
            const ttsRes = await studioApi.generateVoice({
              text: firstLine.text,
              voiceStyle: firstLine.voiceStyle,
              language: options.language,
              emotion: firstLine.emotion,
            });
            scenes[i] = {
              ...scenes[i],
              dialogues: scenes[i].dialogues.map((d, dIdx) =>
                dIdx === 0 ? { ...d, audioUrl: ttsRes.audioUrl } : d
              ),
            };
            voiceCount++;
          } catch (ttsErr) {
            lastTtsErr = ttsErr instanceof StudioApiError ? ttsErr.payload.error : 'TTS unavailable.';
            break;
          }
        }
        if (voiceCount > 0) {
          mark(7, 'done', `Synthesized ${voiceCount} voice line(s).`);
        } else {
          mark(7, 'limited', `${lastTtsErr || 'Voice generation unavailable.'} Free browser TTS is ready in Editor.`);
        }
      } else {
        mark(7, 'limited', 'Auto cloud voice skipped. Free browser TTS is ready in Editor.');
      }

      mark(8, 'running', 'Synthesizing original sound effects...');
      try {
        const sfxRes = await studioApi.generateSfx({
          kind: scenes[0]?.sfx || bp.musicPreset || 'horror_ambience',
          durationSec: 6,
        });
        if (scenes[0]) {
          scenes[0] = { ...scenes[0], sfxUrl: sfxRes.audioUrl };
        }
        mark(8, 'done', 'Original WAV sound effects synthesized.');
      } catch {
        mark(8, 'limited', 'SFX synthesis skipped.');
      }

      let musicTrackUrl: string | undefined = audioUploads[0]?.url;
      let musicSource: StudioProject['musicSource'] = audioUploads[0] ? 'user_upload' : 'none';
      if (musicTrackUrl) {
        mark(9, 'done', 'Attached your uploaded music track.');
      } else if (options.autoGenerateMusic) {
        mark(9, 'running', 'Composing music track with Lyria 4...');
        try {
          const musRes = await studioApi.generateMusic(
            `${options.category} background music, cinematic, no vocals, fitting mood: ${bp.title}`
          );
          musicTrackUrl = musRes.audioUrl;
          musicSource = 'lyria';
          mark(9, 'done', 'Background track composed with Lyria 4.');
        } catch (musErr) {
          const fallback = await studioApi.generateSfx({
            kind: bp.musicPreset || 'horror_ambience',
            durationSec: Math.min(24, Math.max(8, options.durationSec)),
          });
          musicTrackUrl = fallback.audioUrl;
          musicSource = 'procedural_wav';
          const reason = musErr instanceof StudioApiError ? musErr.payload.error : 'Lyria 4 unavailable';
          mark(9, 'limited', `${reason}. Attached original procedural WAV ambient bed.`);
        }
      } else {
        const ambient = await studioApi.generateSfx({
          kind: bp.musicPreset || 'horror_ambience',
          durationSec: Math.min(24, Math.max(8, options.durationSec)),
        });
        musicTrackUrl = ambient.audioUrl;
        musicSource = 'procedural_wav';
        mark(9, 'done', 'Original procedural ambient bed attached.');
      }

      mark(10, 'done', `${scenes.length} viral subtitle cues synced.`);
      mark(11, 'done', 'Timeline assembled and ready in CapCut Editor.');

      const project: StudioProject = {
        id: `proj_${Date.now()}`,
        title: bp.title,
        prompt: options.prompt,
        category: options.category,
        durationSec: options.durationSec,
        language: options.language,
        aspectRatio: options.aspectRatio,
        quality: options.quality,
        storyOutline: bp.storyOutline,
        synopsis: bp.synopsis,
        characters,
        scenes,
        uploads: options.uploads || [],
        musicTrackUrl,
        musicPreset: bp.musicPreset || 'horror_ambience',
        musicSource,
        subtitleStyle: options.language === 'English' ? 'mrbeast_yellow' : 'hindi_bold',
        subtitleUppercase: true,
        subtitlePosition: 'bottom',
        subtitleScale: 1,
        globalFilter: 'none',
        musicVolume: 0.3,
        voiceVolume: 1.0,
        social: bp.social,
        pipeline: [],
        createdAt: now,
        updatedAt: now,
        usedModel: storyRes.usedModel,
        thinkingSummary: storyRes.thinkingSummary,
      };

      mark(12, 'done', 'Click Export Final MP4 in Video Editor to render via FFmpeg.');
      const saved = await studioApi.saveProject(project);
      setActiveProject(saved.project);
      setProjects((prev) => [saved.project, ...prev.filter((p) => p.id !== saved.project.id)]);
      setActiveView('editor');
    } catch (err) {
      runStatus = 'error';
      if (err instanceof StudioApiError) {
        setError(err.payload);
        mark(2, 'error', err.payload.error);
      } else {
        const msg = err instanceof Error ? err.message : 'Story production failed.';
        setError(msg);
        mark(2, 'error', msg);
      }
    } finally {
      finishWorkRun(runId, runStatus);
      setIsGenerating(false);
    }
  };

  const handleGenerateRealReel = async (options: RealReelOptions) => {
    setError(null);
    setIsGenerating(true);
    const runId = startWorkRun(
      options.prompt || `${options.category} 3D Reel`,
      'real_reels'
    );
    let runStatus: 'done' | 'error' = 'done';

    const mark = (step: number, status: PipelineStepState['status'], detail?: string) => {
      setStepStatus(step, status, detail, runId);
    };

    try {
      mark(1, 'running', 'Building 3D viral reel blueprint...');
      const proj = buildFreeRealReelProject({
        prompt: options.prompt,
        category: options.category,
        durationSec: options.durationSec,
        language: options.language,
        aspectRatio: options.aspectRatio,
        quality: options.quality,
        sfxPreset: options.sfxPreset,
        presetArt: options.presetArt,
      });

      mark(1, 'done', `${options.category} · ${options.aspectRatio} · ${options.quality}`);

      // Optional real Gemini story/dialogue upgrade with seamless free fallback
      if (options.tryCloudGemini) {
        mark(2, 'running', 'Trying real Gemini AI story & dialogues...');
        try {
          const storyRes = await studioApi.generateStory({
            prompt: options.prompt,
            category: options.category,
            durationSec: options.durationSec,
            language: options.language,
            aspectRatio: options.aspectRatio,
            quality: options.quality,
            useHighThinking: false,
          });
          const bp = storyRes.blueprint;
          if (bp?.title) proj.title = bp.title;
          if (bp?.synopsis) proj.synopsis = bp.synopsis;
          if (bp?.scenes && bp.scenes.length > 0) {
            proj.scenes = proj.scenes.map((baseScene, idx) => {
              const aiScene = bp.scenes[idx];
              if (!aiScene) return baseScene;
              return {
                ...baseScene,
                title: aiScene.title || baseScene.title,
                subtitleText: aiScene.subtitleText || baseScene.subtitleText,
                videoPrompt: aiScene.videoPrompt || baseScene.videoPrompt,
                sfx: aiScene.sfx || baseScene.sfx,
                dialogues: (aiScene.dialogues && aiScene.dialogues.length > 0
                  ? aiScene.dialogues.map((d, dIdx) => ({
                      id: `dlg_${Date.now()}_${idx}_${dIdx}`,
                      characterName: d.characterName,
                      voiceStyle: d.voiceStyle,
                      text: d.text,
                      emotion: d.emotion,
                    }))
                  : baseScene.dialogues),
              };
            });
          }
          proj.usedModel = storyRes.usedModel;
          mark(2, 'done', `Upgraded with real ${storyRes.usedModel}.`);
          mark(3, 'done', `${proj.scenes.length} viral dialogues written by Gemini.`);
        } catch (storyErr) {
          const msg = storyErr instanceof StudioApiError ? storyErr.payload.error : 'Cloud Gemini unavailable';
          mark(2, 'limited', `${msg}. Using built-in 3D viral comedy script instead.`);
          mark(3, 'done', `${proj.scenes.length} viral dialogues generated locally.`);
        }
      } else {
        mark(2, 'done', `${proj.title} (Free Local 3D Engine)`);
        mark(3, 'done', `${proj.scenes.length} talking-reel dialogues ready.`);
      }

      mark(4, 'done', `${proj.characters.length} 3D character(s) configured.`);
      mark(5, 'done', 'High-contrast 3D artwork + Kling/GPT/Omni prompt pack ready.');

      // Optional real Omni 1.2 Flash 3D video clip for Scene 1
      if (options.tryCloudOmniVideo && proj.scenes.length > 0) {
        mark(6, 'running', 'Trying real Omni 1.2 Flash 3D clip...');
        try {
          const vidRes = await studioApi.generateVideo({
            prompt: proj.scenes[0].videoPrompt,
            aspectRatio: options.aspectRatio === '16:9' ? '16:9' : '9:16',
            durationSec: Math.max(3, Math.min(10, proj.scenes[0].durationSec)),
            resolution: options.quality === '4K' ? '1080p' : '720p',
          });
          proj.scenes[0] = {
            ...proj.scenes[0],
            videoUrl: vidRes.videoUrl,
            mediaSource: 'omni_video',
            status: 'ready',
          };
          mark(6, 'done', 'Real Omni 1.2 Flash 3D clip generated!');
        } catch (vidErr) {
          const msg = vidErr instanceof StudioApiError ? vidErr.payload.error : 'Omni Flash unavailable';
          mark(6, 'limited', `${msg}. Keeping 3D motion frame + Kling/Omni prompt pack.`);
        }
      } else {
        mark(6, 'done', 'Kling AI & Omni 3D motion prompts ready (enable toggle to try Omni API).');
      }

      // Auto-try real Gemini TTS voices with honest free fallback
      if (options.tryCloudGemini && proj.scenes.length > 0) {
        mark(7, 'running', `Generating ${options.language} talking character voices...`);
        let voiceCount = 0;
        let lastErr = '';
        for (let i = 0; i < Math.min(proj.scenes.length, 2); i++) {
          const firstLine = proj.scenes[i].dialogues[0];
          if (!firstLine?.text?.trim()) continue;
          try {
            const ttsRes = await studioApi.generateVoice({
              text: firstLine.text,
              voiceStyle: firstLine.voiceStyle,
              language: options.language,
              emotion: firstLine.emotion,
            });
            proj.scenes[i] = {
              ...proj.scenes[i],
              dialogues: proj.scenes[i].dialogues.map((d, dIdx) =>
                dIdx === 0 ? { ...d, audioUrl: ttsRes.audioUrl } : d
              ),
            };
            voiceCount++;
          } catch (ttsErr) {
            lastErr = ttsErr instanceof StudioApiError ? ttsErr.payload.error : 'Cloud TTS unavailable';
            break;
          }
        }
        if (voiceCount > 0) {
          mark(7, 'done', `Real Gemini TTS voice generated for ${voiceCount} scene(s)!`);
        } else {
          mark(7, 'limited', `${lastErr}. Free browser voice preview ready in Editor.`);
        }
      } else {
        mark(7, 'done', 'Free browser voice preview ready in CapCut Editor.');
      }

      // Always generate REAL free WAV SFX & upbeat music bed
      mark(8, 'running', 'Synthesizing viral comedy/beat WAV sound effects...');
      try {
        const sfxRes = await studioApi.generateSfx({
          kind: proj.scenes[0]?.sfx || proj.musicPreset,
          durationSec: 6,
        });
        proj.scenes = proj.scenes.map((s, idx) =>
          idx === 0 ? { ...s, sfxUrl: sfxRes.audioUrl } : s
        );
        mark(8, 'done', `Real ${proj.scenes[0]?.sfx} WAV SFX attached.`);
      } catch {
        mark(8, 'limited', 'SFX will synthesize during MP4 export.');
      }

      mark(9, 'running', 'Synthesizing background music bed...');
      try {
        const bgRes = await studioApi.generateSfx({
          kind: proj.musicPreset,
          durationSec: Math.min(24, Math.max(8, options.durationSec)),
        });
        proj.musicTrackUrl = bgRes.audioUrl;
        proj.musicSource = 'procedural_wav';
        mark(9, 'done', `Real ${proj.musicPreset} WAV music bed attached.`);
      } catch {
        mark(9, 'limited', 'Upload MP3/WAV anytime in Editor.');
      }

      mark(10, 'done', `CapCut viral subtitle style (${proj.subtitleStyle}) synced.`);
      mark(11, 'done', `Auto-edited with ${proj.globalFilter} filter, transitions & zoom!`);
      mark(12, 'done', `Ready for ${options.quality} MP4 export in CapCut Editor!`);

      const saved = await studioApi.saveProject(proj);
      setActiveProject(saved.project);
      setProjects((prev) => [saved.project, ...prev.filter((p) => p.id !== saved.project.id)]);
    } catch (err) {
      runStatus = 'error';
      const msg = err instanceof Error ? err.message : 'Could not build 3D reel.';
      setError(msg);
      mark(2, 'error', msg);
    } finally {
      finishWorkRun(runId, runStatus);
      setIsGenerating(false);
    }
  };

  const handleCreateStarterProject = () => {
    const starter = buildFreeAutoProject({
      prompt: 'My custom uploaded characters and viral story',
      category: 'Roblox Horror Stories',
      durationSec: 30,
      language: 'Hinglish',
      aspectRatio: '9:16',
      quality: '720p',
      uploads: [],
    });
    persistProject(starter);
    return starter;
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await studioApi.deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      if (activeProject?.id === id) {
        setActiveProject(null);
      }
    } catch {
      setError('Could not delete project.');
    }
  };

  const latestRun = workRuns[0];
  const isAiWorking = isGenerating || latestRun?.status === 'running';

  return (
    <div className="min-h-screen studio-canvas text-zinc-100 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        hasActiveProject={Boolean(activeProject)}
        projectCount={projects.length}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={activeView}
          projectTitle={activeProject?.title}
          onNewProject={() => setActiveView('generator')}
          onGoExport={() => setActiveView('editor')}
          canExport={Boolean(activeProject)}
          onOpenActivity={() => setIsActivityOpen(true)}
          isAiWorking={isAiWorking}
          activityCount={workRuns.length}
        />

        <main className="flex-1 min-w-0 overflow-y-auto">
          {activeView === 'generator' && (
            <StudioHome
              isGenerating={isGenerating}
              pipeline={pipeline}
              runTitle={latestRun?.title}
              runStartedAt={latestRun?.startedAt}
              runEndedAt={latestRun?.endedAt}
              error={error}
              onDismissError={() => setError(null)}
              onGenerate={handleGenerate}
              onOpenEditor={() => setActiveView('editor')}
              onOpenChat={() => setActiveView('chat')}
              onOpenRealReels={() => setActiveView('real_reels')}
              hasProject={Boolean(activeProject)}
            />
          )}

          {activeView === 'real_reels' && (
            <RealReelsStudio
              isGenerating={isGenerating}
              pipeline={pipeline}
              runTitle={latestRun?.title}
              runStartedAt={latestRun?.startedAt}
              runEndedAt={latestRun?.endedAt}
              error={error}
              onDismissError={() => setError(null)}
              activeProject={activeProject}
              onGenerateRealReel={handleGenerateRealReel}
              onOpenEditor={() => setActiveView('editor')}
            />
          )}

          {activeView === 'editor' && (
            <VideoEditor
              project={activeProject}
              onUpdateProject={persistProject}
              onGoCreate={() => setActiveView('generator')}
            />
          )}

          {activeView === 'characters' && (
            <CharactersView
              project={activeProject}
              onUpdateProject={persistProject}
              onCreateStarterProject={handleCreateStarterProject}
            />
          )}

          {activeView === 'social' && (
            <SocialPackageView
              project={activeProject}
              onUpdateProject={persistProject}
              onGoCreate={() => setActiveView('generator')}
            />
          )}

          {activeView === 'research' && <ResearchLabView />}

          {activeView === 'voice' && (
            <LiveVoiceDirector
              onCreateVideoFromVoice={(spokenPrompt) => {
                void handleGenerate({
                  prompt: spokenPrompt,
                  category: spokenPrompt.toLowerCase().includes('funny')
                    ? 'Roblox Funny Videos'
                    : 'Roblox Horror Stories',
                  durationSec: 30,
                  language: 'Hinglish',
                  aspectRatio: '9:16',
                  quality: '720p',
                  mode: 'free_instant',
                  useHighThinking: false,
                  autoGenerateImages: false,
                  autoGenerateVideos: false,
                  autoGenerateVoices: false,
                  autoGenerateMusic: false,
                  uploads: [],
                });
              }}
            />
          )}

          {activeView === 'chat' && (
            <StudioChatView
              onQuickCreate={(promptText, cat) => {
                void handleGenerate({
                  prompt: promptText,
                  category: cat,
                  durationSec: 30,
                  language: 'Hinglish',
                  aspectRatio: '9:16',
                  quality: '720p',
                  mode: 'free_instant',
                  useHighThinking: false,
                  autoGenerateImages: false,
                  autoGenerateVideos: false,
                  autoGenerateVoices: false,
                  autoGenerateMusic: false,
                  uploads: [],
                });
              }}
              onOpenEditor={() => setActiveView('editor')}
              onOpenCharacters={() => setActiveView('characters')}
              onAttachUploadToProject={(asset) => {
                const target = activeProject || handleCreateStarterProject();
                const updated: StudioProject = {
                  ...target,
                  uploads: [...(target.uploads || []), asset],
                  musicTrackUrl: asset.kind === 'audio' ? asset.url : target.musicTrackUrl,
                  musicSource: asset.kind === 'audio' ? 'user_upload' : target.musicSource,
                };
                persistProject(updated);
              }}
            />
          )}

          {activeView === 'library' && (
            <LibrarySearchView
              projects={projects}
              activeProjectId={activeProject?.id}
              onOpenProject={(p) => {
                setActiveProject(p);
                setActiveView('editor');
              }}
              onDeleteProject={handleDeleteProject}
              onUseTemplatePrompt={(promptText, cat) => {
                void handleGenerate({
                  prompt: promptText,
                  category: cat,
                  durationSec: 30,
                  language: 'Hinglish',
                  aspectRatio: '9:16',
                  quality: '720p',
                  mode: 'free_instant',
                  useHighThinking: false,
                  autoGenerateImages: false,
                  autoGenerateVideos: false,
                  autoGenerateVoices: false,
                  autoGenerateMusic: false,
                  uploads: [],
                });
              }}
            />
          )}
        </main>
      </div>

      <ActivityDrawer
        runs={workRuns}
        isOpen={isActivityOpen}
        onToggleOpen={() => setIsActivityOpen((v) => !v)}
        onClearHistory={() => {
          setWorkRuns([]);
          setPipeline(null);
          try {
            window.localStorage.removeItem(WORK_RUNS_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
        }}
      />
    </div>
  );
}
