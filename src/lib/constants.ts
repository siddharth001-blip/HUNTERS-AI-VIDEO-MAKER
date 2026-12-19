import type {
  AspectRatioImage,
  AspectRatioVideo,
  LanguageOption,
  SfxKind,
  TransitionPreset,
  VideoFilterPreset,
  VideoQuality,
  ViralSubtitleStyle,
  VoiceStyle,
} from '../types/studio';

export const APP_NAME = 'HUNTER AI VIDEO MAKER';
export const APP_TAGLINE = 'ONE IDEA. ONE CLICK. INFINITE STORIES.';
export const APP_LOGO = '/src/assets/images/hunter_blue_logo_1797679125004.jpg';

export const HERO_ART = '/src/assets/images/hero_studio_showcase_1797672318438.jpg';

export const VIRAL_SUBTITLE_STYLES: Array<{
  id: ViralSubtitleStyle;
  label: string;
  preview: string;
  containerClass: string;
  textClass: string;
}> = [
  {
    id: 'mrbeast_yellow',
    label: 'Beast Pop',
    preview: 'WAIT FOR IT!',
    containerClass: 'bg-transparent',
    textClass: 'font-display font-extrabold text-yellow-300 drop-shadow-[0_3px_0_rgba(0,0,0,1)] tracking-wide',
  },
  {
    id: 'hormozi_box',
    label: 'Creator Box',
    preview: 'WATCH THIS',
    containerClass: 'bg-emerald-500 px-3 py-1 rounded-md shadow-lg',
    textClass: 'font-display font-extrabold text-black tracking-wide',
  },
  {
    id: 'neon_cyber',
    label: 'Neon Glow',
    preview: 'MIDNIGHT 3AM',
    containerClass: 'bg-black/60 border border-sky-400/60 px-3 py-1 rounded-lg shadow-[0_0_20px_rgba(56,189,248,0.65)]',
    textClass: 'font-display font-bold text-sky-300 tracking-wider',
  },
  {
    id: 'horror_flicker',
    label: 'Horror Blood',
    preview: 'RUN NOW...',
    containerClass: 'bg-black/80 border border-rose-600/50 px-3 py-1 rounded',
    textClass: 'font-display font-bold text-rose-500 drop-shadow-[0_0_12px_rgba(244,63,94,0.8)] tracking-widest',
  },
  {
    id: 'hindi_bold',
    label: 'Desi Bold',
    preview: 'BHAI DEKH!',
    containerClass: 'bg-violet-600 px-3.5 py-1 rounded-lg shadow-lg border border-white/25',
    textClass: 'font-bold text-white tracking-wide',
  },
  {
    id: 'gradient_pop',
    label: 'Viral Gradient',
    preview: 'CRAZY TWIST',
    containerClass: 'bg-black/75 px-3 py-1 rounded-lg',
    textClass: 'font-display font-extrabold bg-gradient-to-r from-fuchsia-400 via-violet-300 to-sky-400 bg-clip-text text-transparent',
  },
  {
    id: 'clean_cinema',
    label: 'Cinema Clean',
    preview: 'Chapter One',
    containerClass: 'bg-black/60 px-3 py-1 rounded',
    textClass: 'font-medium text-zinc-100 tracking-normal',
  },
  {
    id: 'typewriter',
    label: 'Story Type',
    preview: '12:00 AM...',
    containerClass: 'bg-zinc-950/90 border border-white/20 px-3 py-1 rounded',
    textClass: 'font-mono font-semibold text-amber-200 tracking-tight',
  },
];

export const VIDEO_FILTER_PRESETS: Array<{
  id: VideoFilterPreset;
  label: string;
  cssFilter: string;
  ffmpegFilter: string;
}> = [
  { id: 'none', label: 'Original', cssFilter: 'none', ffmpegFilter: '' },
  {
    id: 'horror_dark',
    label: 'Horror Dark',
    cssFilter: 'contrast(1.25) brightness(0.78) saturate(0.65) hue-rotate(-10deg)',
    ffmpegFilter: 'eq=contrast=1.22:brightness=-0.12:saturation=0.65',
  },
  {
    id: 'cyber_neon',
    label: 'Cyber Neon',
    cssFilter: 'contrast(1.18) saturate(1.55) hue-rotate(12deg)',
    ffmpegFilter: 'eq=contrast=1.18:saturation=1.45',
  },
  {
    id: 'warm_cinema',
    label: 'Warm Cinema',
    cssFilter: 'contrast(1.1) saturate(1.2) sepia(0.18)',
    ffmpegFilter: 'eq=contrast=1.1:saturation=1.18,colorchannelmixer=rr=1.08:bb=0.88',
  },
  {
    id: 'vintage_vhs',
    label: 'VHS Retro',
    cssFilter: 'contrast(1.08) sepia(0.32) brightness(0.95)',
    ffmpegFilter: 'eq=contrast=1.08:saturation=0.8,colorchannelmixer=rr=1.06:gg=0.98:bb=0.82',
  },
  {
    id: 'high_contrast',
    label: 'Punchy HDR',
    cssFilter: 'contrast(1.32) saturate(1.35)',
    ffmpegFilter: 'eq=contrast=1.3:saturation=1.3',
  },
  {
    id: 'bw_noir',
    label: 'B&W Noir',
    cssFilter: 'grayscale(1) contrast(1.35)',
    ffmpegFilter: 'hue=s=0,eq=contrast=1.3',
  },
];

export const TRANSITION_PRESETS: Array<{ id: TransitionPreset; label: string }> = [
  { id: 'cut', label: 'Hard Cut' },
  { id: 'fade', label: 'Smooth Fade' },
  { id: 'zoom_in', label: 'Viral Zoom' },
  { id: 'shake', label: 'Impact Shake' },
  { id: 'glitch', label: 'RGB Glitch' },
];

export const VIRAL_CATEGORIES = [
  'Roblox Horror Stories',
  'Roblox Funny Videos',
  'Roblox Brookhaven Inspired Stories',
  'Roblox Emotional Stories',
  'Roblox Love and Friendship Stories',
  'Roblox School Life',
  'Roblox Rich vs Poor',
  'Roblox Noob vs Pro',
  'Roblox Mystery',
  'Roblox Adventure',
  'Roblox Challenge',
  'Roblox Roleplay',
  'Roblox Cinematic Animations',
] as const;

export const DURATION_OPTIONS: Array<{ label: string; seconds: number }> = [
  { label: '15 sec', seconds: 15 },
  { label: '30 sec', seconds: 30 },
  { label: '60 sec', seconds: 60 },
  { label: '2 min', seconds: 120 },
  { label: 'Custom', seconds: -1 },
];

export const ASPECT_RATIO_VIDEO_OPTIONS: Array<{
  value: AspectRatioVideo;
  label: string;
  hint: string;
}> = [
  { value: '9:16', label: '9:16 Vertical', hint: 'Shorts / Reels / TikTok' },
  { value: '16:9', label: '16:9 Landscape', hint: 'YouTube / Widescreen' },
  { value: '1:1', label: '1:1 Square', hint: 'Feed / Community' },
];

export const IMAGE_ASPECT_RATIOS: AspectRatioImage[] = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
];

export const QUALITY_OPTIONS: Array<{ value: VideoQuality; label: string; note: string }> = [
  { value: '720p', label: '720p HD', note: 'Fastest phone render' },
  { value: '1080p', label: '1080p Full HD (1000p+)', note: 'Crisp viral Reels' },
  { value: '4K', label: '4K Ultra HD', note: 'Maximum clarity' },
];

export const LANGUAGE_OPTIONS: LanguageOption[] = ['English', 'Hindi', 'Hinglish'];

export const VOICE_STYLES: VoiceStyle[] = [
  'Male',
  'Female',
  'Funny',
  'Deep Cinematic',
  'Horror Narrator',
  'Emotional Narrator',
];

export const SFX_OPTIONS: Array<{ value: SfxKind; label: string; description: string }> = [
  { value: 'comedy_bounce', label: 'Comedy Bounce', description: 'Playful Aloo-Baigan reel groove' },
  { value: 'desi_beat', label: 'Viral Desi Beat', description: 'Punchy upbeat bass & rhythm' },
  { value: 'horror_ambience', label: 'Horror Ambience', description: 'Low eerie midnight drone' },
  { value: 'suspense_pulse', label: 'Suspense Pulse', description: 'Tension heartbeat riser' },
  { value: 'footsteps', label: 'Footsteps', description: 'Hollow hallway echoes' },
  { value: 'door_creak', label: 'Door Creak', description: 'Slow rusty hinge' },
  { value: 'funny_boing', label: 'Funny Boing', description: 'Playful slapstick bounce' },
  { value: 'cinematic_boom', label: 'Cinematic Boom', description: 'Deep trailer impact' },
  { value: 'adventure_synth', label: 'Adventure Synth', description: 'Heroic chiptune bed' },
];

export const REAL_REEL_ART = {
  alooBaigan: '/src/assets/images/reel_aloo_baigan_1797678617617.jpg',
  pyaazTamatar: '/src/assets/images/reel_pyaaz_tamatar_1797678617805.jpg',
  cyberTiger: '/src/assets/images/reel_cyber_tiger_1797678618502.jpg',
};

export const REAL_REEL_PRESETS: Array<{
  id: string;
  title: string;
  category: string;
  image: string;
  defaultSfx: SfxKind;
  prompt: string;
  hook: string;
}> = [
  {
    id: 'aloo_baigan',
    title: 'Aloo Baigan Viral Comedy',
    category: '3D Talking Food Comedy',
    image: REAL_REEL_ART.alooBaigan,
    defaultSfx: 'comedy_bounce',
    prompt: 'Funny 3D Pixar-style Indian kitchen comedy where Aloo (angry cute potato) argues with cool Baigan (purple eggplant wearing sunglasses) about who is the real king of sabzi before Paneer walks in with a savage twist!',
    hook: 'Oye Baigan! Sabzi ka raja sirf main hoon!',
  },
  {
    id: 'pyaaz_tamatar',
    title: 'Pyaaz vs Tamatar Drama',
    category: '3D Talking Food Comedy',
    image: REAL_REEL_ART.pyaazTamatar,
    defaultSfx: 'desi_beat',
    prompt: 'Hilarious 3D animated reel where dramatic red Tamatar cries because everyone keeps slicing Pyaaz, while cheeky Pyaaz wears a bandana and roasts Tamatar about rising market prices!',
    hook: 'Bhai ro kyun raha hai? Kata toh main hoon!',
  },
  {
    id: 'cyber_tiger',
    title: 'Neon Tiger 4K Cinematic',
    category: '3D Realistic Story',
    image: REAL_REEL_ART.cyberTiger,
    defaultSfx: 'cinematic_boom',
    prompt: 'Hyper-realistic 4K 3D cinematic reel of an adorable baby Bengal tiger wearing glowing electric blue headphones walking through a rainy neon city street delivering a powerful motivational Hindi punchline.',
    hook: 'Bheed se alag chalna hai toh akele khade ho jao.',
  },
  {
    id: 'chai_biscuit',
    title: 'Chai & Parle-G Heartbreak',
    category: '3D Talking Food Comedy',
    image: REAL_REEL_ART.alooBaigan,
    defaultSfx: 'comedy_bounce',
    prompt: 'Emotional funny 3D animated Indian reel where a tiny crispy biscuit jumps into hot steaming masala chai to save his best friend and delivers a hilarious Bollywood-style goodbye dialogue!',
    hook: 'Mujhe doobne ka dar nahi... bas toote bina nikalna hai!',
  },
];

export const AI_MODEL_CATALOG: Array<{
  id: string;
  family: 'Free' | 'Gemini' | 'Omni' | 'Claude' | 'GPT' | 'Kling';
  label: string;
  bestFor: string;
  availability: 'free_builtin' | 'server_api' | 'prompt_pack';
  note: string;
}> = [
  { id: 'hunter-free', family: 'Free', label: 'Hunter Free Auto Engine', bestFor: 'Instant script + SFX + CapCut edit', availability: 'free_builtin', note: '100% Free · Zero API' },
  { id: 'gemini-helium', family: 'Gemini', label: 'Gemini Helium', bestFor: 'Fast story, hooks & Hinglish dialogues', availability: 'server_api', note: 'Server API Connected' },
  { id: 'gemini-4-carbon', family: 'Gemini', label: 'Gemini 4 Carbon (High Thinking)', bestFor: 'Deep twists & full episodes', availability: 'server_api', note: 'Server API (Paid tier)' },
  { id: 'gemini-4-neon', family: 'Gemini', label: 'Gemini 4 Neon (Vision)', bestFor: 'Image analysis & direction', availability: 'server_api', note: 'Server API (Paid tier)' },
  { id: 'gemini-3.5-flash-lite', family: 'Gemini', label: 'Gemini 3.5 Flash-Lite', bestFor: 'Ultra-fast edits & captions', availability: 'server_api', note: 'Server API Connected' },
  { id: 'gemini-nano-banana-3', family: 'Gemini', label: 'Nano Banana 3', bestFor: '3D character & scene art', availability: 'server_api', note: 'Server API (Paid tier)' },
  { id: 'lyria-4', family: 'Gemini', label: 'Lyria 4 Music', bestFor: 'AI background music tracks', availability: 'server_api', note: 'Server API (Paid tier)' },
  { id: 'gemini-omni-1.2-flash', family: 'Omni', label: 'Omni 1.2 Flash', bestFor: 'Animated 3D video clips', availability: 'server_api', note: 'Server API (Paid tier)' },
  { id: 'claude-opus-4', family: 'Claude', label: 'Claude Opus / Sonnet / Haiku', bestFor: 'Emotional storytelling & viral scripts', availability: 'prompt_pack', note: 'Prompt Pack (External paid API)' },
  { id: 'gpt-4o-sora', family: 'GPT', label: 'GPT-4o / o3 / Sora', bestFor: 'Viral hooks & cinematic camera prompts', availability: 'prompt_pack', note: 'Prompt Pack (External paid API)' },
  { id: 'kling-2-pro', family: 'Kling', label: 'Kling AI 2.0 / 1.6 Pro / Lip-Sync', bestFor: '3D talking food & smooth motion', availability: 'prompt_pack', note: 'Prompt Pack (External paid API)' },
];

export const CHAT_MODELS = [
  { id: 'gemini-helium', label: 'Gemini Helium', role: 'Fast balanced story & general tasks' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', role: 'Ultra-fast hooks & edits' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', role: 'Complex interactive direction (Paid)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (High Thinking)', role: 'Deep narrative reasoning (Paid)' },
] as const;

export const CHAT_PERSONAS = [
  {
    id: 'viral_director',
    label: 'Viral Shorts Director',
    system:
      'You are the lead director at HUNTER AI VIDEO MAKER. Help creators turn one idea into high-retention blocky 3D viral videos for YouTube Shorts, Reels, and TikTok. Keep advice punchy, visual, and structured with hooks, scene pacing, and sound cues.',
  },
  {
    id: 'horror_writer',
    label: 'Horror Story Architect',
    system:
      'You are a Roblox horror storywriter specializing in abandoned schools, 3 AM mysteries, creepy elevators, and Brookhaven urban legends. Craft chilling twists, claustrophobic sound design cues, and sharp cliffhangers.',
  },
  {
    id: 'hinglish_writer',
    label: 'Hindi / Hinglish Dialogue Pro',
    system:
      'You write natural, expressive, funny, and emotional Hindi and Hinglish dialogues tailored for Gen-Z Indian Roblox Shorts viewers. Avoid robotic translations and preserve comic timing.',
  },
  {
    id: 'packaging_strategist',
    label: 'Thumbnails & Retention Pro',
    system:
      'You optimize viral packaging: scroll-stopping 3-second opening hooks, clickable titles under 60 characters, high-contrast thumbnail concepts, and hashtag sets.',
  },
] as const;

export const PIPELINE_TEMPLATE_LABELS = [
  'Understand idea',
  'Generate original story',
  'Write complete dialogues',
  'Design blocky 3D characters',
  'Build environments & scenes',
  'Create animated video clips',
  'Generate character voices',
  'Synthesize sound effects',
  'Compose background music',
  'Sync subtitles & captions',
  'Auto-edit timeline',
  'Render downloadable MP4',
] as const;

export const SHOWCASE_PRESETS: Array<{
  title: string;
  category: string;
  aspectRatio: AspectRatioVideo;
  durationSec: number;
  image: string;
  prompt: string;
}> = [
  {
    title: 'Abandoned School at Midnight',
    category: 'Roblox Horror Stories',
    aspectRatio: '9:16',
    durationSec: 30,
    image: '/src/assets/images/genre_horror_school_1797672318744.jpg',
    prompt:
      'Create a Roblox horror story where a noob enters an abandoned school at midnight with a flickering flashlight and discovers a mysterious locker monster.',
  },
  {
    title: 'Secret Penthouse Twist',
    category: 'Roblox Brookhaven Inspired Stories',
    aspectRatio: '9:16',
    durationSec: 30,
    image: '/src/assets/images/genre_brookhaven_drama_1797672319203.jpg',
    prompt:
      'A stylish Brookhaven-style drama where a girl pretends to be broke to test her new friends outside a twilight glass mansion before revealing she owns the whole skyline.',
  },
  {
    title: 'Portal of the Block Realm',
    category: 'Roblox Adventure',
    aspectRatio: '9:16',
    durationSec: 30,
    image: '/src/assets/images/genre_adventure_portal_1797672319455.jpg',
    prompt:
      'An epic Roblox adventure where a young knight activates an ancient glowing electric blue portal floating above floating stone ruins to rescue a trapped server.',
  },
  {
    title: 'Noob vs Neon Pro Arena',
    category: 'Roblox Noob vs Pro',
    aspectRatio: '16:9',
    durationSec: 30,
    image: '/src/assets/images/genre_noob_vs_pro_1797672318781.jpg',
    prompt:
      'A hilarious yet epic Noob vs Pro arena showdown where a classic noob with a wooden shield accidentally outsmarts a glowing neon-armored pro knight.',
  },
];

export const SEARCHABLE_BLUEPRINTS = [
  {
    id: 'bp_horror_elevator',
    title: '3 AM Elevator Floor 13',
    category: 'Roblox Horror Stories',
    description: 'Two friends press the hidden button in a dark tower elevator and end up in a mirror hallway.',
    tags: ['horror', 'elevator', '3am', 'mystery', 'friends'],
  },
  {
    id: 'bp_rich_poor_cafe',
    title: 'The Last Slice at Brookhaven Cafe',
    category: 'Roblox Rich vs Poor',
    description: 'A millionaire player mocks a noob baker until a secret inspector reveals who owns the cafe.',
    tags: ['rich', 'poor', 'brookhaven', 'emotional', 'karma'],
  },
  {
    id: 'bp_funny_obby',
    title: 'When Lag Hits the Final Jump',
    category: 'Roblox Funny Videos',
    description: 'A confident speedrunner brags on the last stage of a glass bridge obby right before a hilarious lag spike.',
    tags: ['funny', 'obby', 'fail', 'lag', 'noob'],
  },
  {
    id: 'bp_school_exam',
    title: 'Midnight Detention Escape',
    category: 'Roblox School Life',
    description: 'A group of chaotic students sneaks past the robotic hallway monitor to retrieve a missing notebook.',
    tags: ['school', 'escape', 'roleplay', 'stealth', 'comedy'],
  },
  {
    id: 'bp_friendship_pet',
    title: 'Lost Pixel Pup in the Rain',
    category: 'Roblox Emotional Stories',
    description: 'A quiet noob gives away his last umbrella to protect a lost blocky puppy and finds a lifelong best friend.',
    tags: ['emotional', 'friendship', 'kindness', 'wholesome', 'story'],
  },
  {
    id: 'bp_challenge_floor',
    title: '100 Doors No Flashlight Challenge',
    category: 'Roblox Challenge',
    description: 'Two rivals race through 100 glowing neon doors using only sound cues to avoid traps.',
    tags: ['challenge', 'race', 'doors', 'competition', 'fast'],
  },
];
