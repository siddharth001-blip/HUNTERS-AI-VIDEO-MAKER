export type StudioView =
  | 'generator'
  | 'real_reels'
  | 'editor'
  | 'characters'
  | 'social'
  | 'research'
  | 'voice'
  | 'chat'
  | 'library';

export type AspectRatioVideo = '9:16' | '16:9' | '1:1';
export type AspectRatioImage = '1:1' | '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9' | '21:9';
export type VideoQuality = '720p' | '1080p' | '4K';
export type LanguageOption = 'English' | 'Hindi' | 'Hinglish';
export type VoiceStyle =
  | 'Male'
  | 'Female'
  | 'Funny'
  | 'Deep Cinematic'
  | 'Horror Narrator'
  | 'Emotional Narrator';

export type CharacterAnimation = 'Walking' | 'Running' | 'Jumping' | 'Talking' | 'Idle' | 'Surprised';
export type SfxKind =
  | 'horror_ambience'
  | 'footsteps'
  | 'door_creak'
  | 'funny_boing'
  | 'cinematic_boom'
  | 'adventure_synth'
  | 'suspense_pulse'
  | 'comedy_bounce'
  | 'desi_beat';

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  gender: 'Male' | 'Female' | 'Neutral';
  outfit: string;
  hair: string;
  accessories: string;
  expression: string;
  animation: CharacterAnimation;
  consistencySeed: string;
  promptDescription: string;
  imageUrl?: string;
  imageAspectRatio?: AspectRatioImage;
  generationNote?: string;
}

export interface DialogueLine {
  id: string;
  characterName: string;
  voiceStyle: VoiceStyle;
  text: string;
  emotion?: string;
  audioUrl?: string;
  durationSec?: number;
}

export type ViralSubtitleStyle =
  | 'mrbeast_yellow'
  | 'hormozi_box'
  | 'neon_cyber'
  | 'horror_flicker'
  | 'hindi_bold'
  | 'gradient_pop'
  | 'clean_cinema'
  | 'typewriter';

export type VideoFilterPreset =
  | 'none'
  | 'horror_dark'
  | 'cyber_neon'
  | 'warm_cinema'
  | 'vintage_vhs'
  | 'high_contrast'
  | 'bw_noir';

export type TransitionPreset = 'cut' | 'fade' | 'zoom_in' | 'shake' | 'glitch';
export type SubtitlePosition = 'bottom' | 'center' | 'top';

export interface UploadedMediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  mimeType: string;
  url: string;
  sizeBytes?: number;
  createdAt: string;
}

export interface SceneItem {
  id: string;
  index: number;
  title: string;
  durationSec: number;
  environmentPrompt: string;
  cameraAction: string;
  videoPrompt: string;
  dialogues: DialogueLine[];
  subtitleText: string;
  sfx: SfxKind;
  sfxUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaSource: 'none' | 'generated_image' | 'omni_video' | 'reference_art' | 'user_upload';
  status: 'idle' | 'generating_image' | 'generating_video' | 'generating_audio' | 'ready' | 'error';
  errorMessage?: string;
  // CapCut-style edit controls
  speed?: number;
  filter?: VideoFilterPreset;
  transition?: TransitionPreset;
  textOverlay?: string;
  // Multi-engine prompt skill pack (Kling AI / GPT / Omni)
  klingPrompt?: string;
  gptPrompt?: string;
}

export interface SocialPackage {
  youtubeShortsTitle: string;
  youtubeDescription: string;
  instagramCaption: string;
  tiktokCaption: string;
  hashtags: string[];
  viralOpeningHook: string;
  thumbnailPrompt: string;
  thumbnailUrl?: string;
  thumbnailAspectRatio?: AspectRatioImage;
}

export interface PipelineStepState {
  step: number;
  label: string;
  status: 'pending' | 'running' | 'done' | 'limited' | 'error';
  detail?: string;
  durationMs?: number;
}

export interface AIWorkRun {
  id: string;
  title: string;
  source: 'create' | 'real_reels' | 'edit';
  startedAt: number;
  endedAt?: number;
  status: 'running' | 'done' | 'error';
  steps: PipelineStepState[];
}

export interface ExportJob {
  id: string;
  status: 'queued' | 'rendering' | 'done' | 'failed';
  progress: number;
  message: string;
  outputUrl?: string;
  fileSizeBytes?: number;
  error?: string;
  mode?: 'ai_video' | 'storyboard_reel';
}

export interface StudioProject {
  id: string;
  title: string;
  prompt: string;
  category: string;
  durationSec: number;
  language: LanguageOption;
  aspectRatio: AspectRatioVideo;
  quality: VideoQuality;
  storyOutline: string;
  synopsis: string;
  characters: CharacterProfile[];
  scenes: SceneItem[];
  uploads?: UploadedMediaAsset[];
  musicTrackUrl?: string;
  musicPreset: SfxKind;
  musicSource?: 'none' | 'lyria' | 'procedural_wav' | 'user_upload';
  subtitleStyle?: ViralSubtitleStyle;
  subtitleUppercase?: boolean;
  subtitlePosition?: SubtitlePosition;
  subtitleScale?: number;
  globalFilter?: VideoFilterPreset;
  musicVolume?: number;
  voiceVolume?: number;
  social: SocialPackage;
  pipeline: PipelineStepState[];
  lastExport?: ExportJob;
  createdAt: string;
  updatedAt: string;
  usedModel?: string;
  thinkingSummary?: string;
  warnings?: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  thoughtSummary?: string;
  timestamp: string;
  error?: boolean;
}

export interface ResearchFinding {
  id: string;
  prompt: string;
  mode: 'deep_research' | 'quick_search';
  interactionId?: string;
  status: 'idle' | 'running' | 'completed' | 'failed';
  progressText?: string;
  reportText: string;
  thoughts: string[];
  citations: Array<{ title?: string; url: string }>;
  error?: string;
  createdAt: string;
}

export interface ApiErrorPayload {
  error: string;
  code?: string;
  requiresPaidKey?: boolean;
  model?: string;
  hint?: string;
}
