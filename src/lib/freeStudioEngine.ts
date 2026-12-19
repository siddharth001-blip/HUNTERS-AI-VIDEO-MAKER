import type {
  AspectRatioVideo,
  CharacterProfile,
  LanguageOption,
  SceneItem,
  SfxKind,
  StudioProject,
  TransitionPreset,
  UploadedMediaAsset,
  VideoFilterPreset,
  VideoQuality,
  ViralSubtitleStyle,
  VoiceStyle,
} from '../types/studio';

const GENRE_ART = {
  horror: '/src/assets/images/genre_horror_school_1797672318744.jpg',
  brookhaven: '/src/assets/images/genre_brookhaven_drama_1797672319203.jpg',
  adventure: '/src/assets/images/genre_adventure_portal_1797672319455.jpg',
  noob: '/src/assets/images/genre_noob_vs_pro_1797672318781.jpg',
  hero: '/src/assets/images/hero_studio_showcase_1797672318438.jpg',
};

export function pickStudioArtForCategory(category: string): string {
  const l = category.toLowerCase();
  if (l.includes('horror') || l.includes('mystery') || l.includes('school')) return GENRE_ART.horror;
  if (l.includes('brookhaven') || l.includes('rich') || l.includes('love') || l.includes('emotional')) {
    return GENRE_ART.brookhaven;
  }
  if (l.includes('noob') || l.includes('funny') || l.includes('challenge')) return GENRE_ART.noob;
  return GENRE_ART.adventure;
}

export function pickDefaultStyleForCategory(category: string, language: LanguageOption): {
  subtitleStyle: ViralSubtitleStyle;
  filter: VideoFilterPreset;
  transition: TransitionPreset;
  musicPreset: SfxKind;
  voiceStyle: VoiceStyle;
} {
  const l = category.toLowerCase();
  if (l.includes('horror') || l.includes('mystery')) {
    return {
      subtitleStyle: 'horror_flicker',
      filter: 'horror_dark',
      transition: 'shake',
      musicPreset: 'horror_ambience',
      voiceStyle: 'Horror Narrator',
    };
  }
  if (l.includes('funny') || l.includes('challenge')) {
    return {
      subtitleStyle: 'mrbeast_yellow',
      filter: 'high_contrast',
      transition: 'zoom_in',
      musicPreset: 'funny_boing',
      voiceStyle: 'Funny',
    };
  }
  if (l.includes('brookhaven') || l.includes('rich') || l.includes('emotional') || l.includes('love')) {
    return {
      subtitleStyle: language === 'English' ? 'hormozi_box' : 'hindi_bold',
      filter: 'warm_cinema',
      transition: 'fade',
      musicPreset: 'cinematic_boom',
      voiceStyle: 'Emotional Narrator',
    };
  }
  return {
    subtitleStyle: language === 'English' ? 'neon_cyber' : 'hindi_bold',
    filter: 'cyber_neon',
    transition: 'zoom_in',
    musicPreset: 'adventure_synth',
    voiceStyle: 'Deep Cinematic',
  };
}

/** 100% Free Local Story & Auto-Edited Project Builder (Zero API key required) */
export function buildFreeAutoProject(params: {
  prompt: string;
  category: string;
  durationSec: number;
  language: LanguageOption;
  aspectRatio: AspectRatioVideo;
  quality: VideoQuality;
  uploads?: UploadedMediaAsset[];
  characters?: CharacterProfile[];
}): StudioProject {
  const now = new Date().toISOString();
  const cleanPrompt = params.prompt.trim();
  const defaults = pickDefaultStyleForCategory(params.category, params.language);
  const targetScenes = params.durationSec <= 15 ? 3 : params.durationSec <= 30 ? 4 : params.durationSec <= 60 ? 5 : 6;
  const perSceneSec = Math.max(3, Math.round(params.durationSec / targetScenes));
  const isHi = params.language === 'Hindi' || params.language === 'Hinglish';
  const shortTopic = cleanPrompt.split(/\s+/).slice(0, 5).join(' ').replace(/[.,!?]+$/, '');

  const imageUploads = (params.uploads || []).filter((u) => u.kind === 'image');
  const videoUploads = (params.uploads || []).filter((u) => u.kind === 'video');
  const audioUploads = (params.uploads || []).filter((u) => u.kind === 'audio');

  const characters: CharacterProfile[] =
    params.characters && params.characters.length > 0
      ? params.characters
      : [
          {
            id: `char_${Date.now()}_0`,
            name: isHi ? 'Rohan (Noob)' : 'Noob Hunter',
            role: 'Main Hero',
            gender: 'Male',
            outfit: 'Classic blue jacket with glowing purple hoodie trim',
            hair: 'Messy spiky dark hair',
            accessories: 'Mini flashlight & neon backpack',
            expression: 'Surprised',
            animation: 'Walking',
            consistencySeed: 'FREE-0101',
            promptDescription: 'Expressive blocky 3D hero character.',
            imageUrl: imageUploads[0]?.url || pickStudioArtForCategory(params.category),
          },
          {
            id: `char_${Date.now()}_1`,
            name: isHi ? 'Shadow Pro' : 'Mystery Shadow',
            role: 'Twist Character',
            gender: 'Neutral',
            outfit: 'Dark cyber armor with electric blue glow',
            hair: 'Glowing visor helmet',
            accessories: 'Energy blade',
            expression: 'Intense',
            animation: 'Running',
            consistencySeed: 'FREE-0202',
            promptDescription: 'Dramatic antagonist or surprise ally.',
            imageUrl: imageUploads[1]?.url || GENRE_ART.noob,
          },
        ];

  const hookLines = isHi
    ? [
        `Wait... ${shortTopic} ka sach kisi ko nahi pata tha!`,
        `Raat ke 12 baje jab gate khula, sab shock ho gaye...`,
        `Is scene ke baad jo hua, woh dekh ke hosh ud jayenge!`,
        `Aakhir tak dekho — climax bilkul insane hai!`,
        `Like aur subscribe karo Part 2 ke liye!`,
        `Kya tum akele wahan jaane ki himmat karte?`,
      ]
    : [
        `Nobody believed what happened with ${shortTopic}...`,
        `At midnight, the lights flickered and the secret appeared!`,
        `He tried to run — but the twist changed everything.`,
        `Watch till the final second for the real reveal!`,
        `Comment PART 2 if you survived this twist!`,
        `Would you open that door at 3 AM?`,
      ];

  const sceneTitles = isHi
    ? ['Viral Hook Opening', 'Daraawni / Crazy Entry', 'Secret Clue Mila', 'Mega Twist Reveal', 'Climax Chase', 'Outro & Part 2']
    : ['Viral Hook', 'The Setup', 'Hidden Discovery', 'Big Plot Twist', 'Final Climax', 'Outro CTA'];

  const fallbackArts = [
    pickStudioArtForCategory(params.category),
    GENRE_ART.hero,
    GENRE_ART.adventure,
    GENRE_ART.noob,
    GENRE_ART.brookhaven,
    GENRE_ART.horror,
  ];

  const scenes: SceneItem[] = Array.from({ length: targetScenes }).map((_, idx) => {
    const vid = videoUploads[idx];
    const img = imageUploads[idx] || (!vid ? undefined : undefined);
    const chosenImage = img?.url || fallbackArts[idx % fallbackArts.length];
    const lineText = hookLines[idx % hookLines.length];

    return {
      id: `scene_${Date.now()}_${idx}`,
      index: idx + 1,
      title: sceneTitles[idx % sceneTitles.length],
      durationSec: perSceneSec,
      environmentPrompt: `${params.category} scene inspired by: ${cleanPrompt}`,
      cameraAction: idx === 0 ? 'Fast push-in hook zoom' : idx % 2 === 0 ? 'Slow dramatic pan' : 'Impact shake reveal',
      videoPrompt: `${cleanPrompt} — ${sceneTitles[idx % sceneTitles.length]}`,
      subtitleText: lineText,
      sfx: idx === 0 ? 'cinematic_boom' : defaults.musicPreset,
      dialogues: [
        {
          id: `dlg_${Date.now()}_${idx}_0`,
          characterName: characters[idx % characters.length].name,
          voiceStyle: defaults.voiceStyle,
          text: lineText,
          emotion: idx === 0 ? 'Urgent' : 'Dramatic',
        },
      ],
      videoUrl: vid?.url,
      imageUrl: vid ? undefined : chosenImage,
      mediaSource: vid ? 'user_upload' : img ? 'user_upload' : 'reference_art',
      status: 'ready',
      speed: idx === 0 ? 1.05 : 1,
      filter: defaults.filter,
      transition: idx === 0 ? 'zoom_in' : defaults.transition,
      textOverlay: idx === 0 ? (isHi ? 'PART 1' : 'WAIT FOR IT') : undefined,
    };
  });

  const hashtags = ['#HunterAI', '#RobloxShorts', '#ViralStory', '#CapCutEdit', '#TrendingReels', isHi ? '#HindiGaming' : '#GamingShorts'];

  return {
    id: `proj_${Date.now()}`,
    title: shortTopic.slice(0, 48) || 'Hunter Viral Story',
    prompt: cleanPrompt,
    category: params.category,
    durationSec: params.durationSec,
    language: params.language,
    aspectRatio: params.aspectRatio,
    quality: params.quality,
    storyOutline: `${params.category} (${params.language}): ${cleanPrompt}`,
    synopsis: isHi
      ? `Auto-edited free viral draft ready hai! Isme ${scenes.length} scenes, CapCut-style subtitles (${defaults.subtitleStyle}), ${defaults.filter} filter, aur SFX presets pehle se laga diye gaye hain.`
      : `Auto-edited free viral project with ${scenes.length} scenes, CapCut-style subtitles, ${defaults.filter} color grading, transitions, and royalty-free SFX.`,
    characters,
    scenes,
    uploads: params.uploads || [],
    musicPreset: defaults.musicPreset,
    musicTrackUrl: audioUploads[0]?.url,
    musicSource: audioUploads[0] ? 'user_upload' : 'procedural_wav',
    subtitleStyle: defaults.subtitleStyle,
    subtitleUppercase: true,
    subtitlePosition: 'bottom',
    subtitleScale: 1,
    globalFilter: defaults.filter,
    musicVolume: 0.3,
    voiceVolume: 1.0,
    social: {
      youtubeShortsTitle: `${shortTopic} | 😱 Ending Shock Kar Degi! #Shorts`,
      youtubeDescription: `${cleanPrompt}\n\nEdited with HUNTER AI VIDEO MAKER.\n${hashtags.join(' ')}`,
      instagramCaption: `${hookLines[0]}\n\n${hashtags.join(' ')}`,
      tiktokCaption: `${hookLines[0]} ${hashtags.slice(0, 4).join(' ')}`,
      hashtags,
      viralOpeningHook: hookLines[0],
      thumbnailPrompt: `Dramatic blocky 3D viral thumbnail for: ${cleanPrompt}`,
      thumbnailUrl: scenes[0]?.imageUrl || pickStudioArtForCategory(params.category),
    },
    pipeline: [],
    createdAt: now,
    updatedAt: now,
    usedModel: 'hunter-free-local-engine',
  };
}

/** 100% Free Real AI 3D Viral Reels Builder (Aloo Baigan, Talking Food, 4K Realistic 3D) with Kling/GPT/Omni prompt packs */
export function buildFreeRealReelProject(params: {
  prompt: string;
  category: string;
  durationSec: number;
  language: LanguageOption;
  aspectRatio: AspectRatioVideo;
  quality: VideoQuality;
  sfxPreset?: SfxKind;
  presetArt?: string;
}): StudioProject {
  const now = new Date().toISOString();
  const cleanPrompt = params.prompt.trim();
  const lower = `${cleanPrompt} ${params.category}`.toLowerCase();
  const isHi = params.language === 'Hindi' || params.language === 'Hinglish';
  const isAloo = lower.includes('aloo') || lower.includes('baigan') || lower.includes('potato') || lower.includes('eggplant') || lower.includes('sabzi');
  const isTamatar = lower.includes('tamatar') || lower.includes('pyaaz') || lower.includes('tomato') || lower.includes('onion');
  const isTiger = lower.includes('tiger') || lower.includes('city') || lower.includes('neon') || lower.includes('motivational');

  const reelArt = {
    aloo: '/src/assets/images/reel_aloo_baigan_1797678617617.jpg',
    tamatar: '/src/assets/images/reel_pyaaz_tamatar_1797678617805.jpg',
    tiger: '/src/assets/images/reel_cyber_tiger_1797678618502.jpg',
  };

  const heroImage = params.presetArt || (isAloo ? reelArt.aloo : isTamatar ? reelArt.tamatar : isTiger ? reelArt.tiger : reelArt.aloo);
  const musicPreset: SfxKind = params.sfxPreset || (isTiger ? 'cinematic_boom' : isTamatar ? 'desi_beat' : 'comedy_bounce');
  const targetScenes = params.durationSec <= 15 ? 3 : params.durationSec <= 30 ? 4 : 5;
  const perSceneSec = Math.max(4, Math.round(params.durationSec / targetScenes));
  const shortTitle = cleanPrompt.split(/\s+/).slice(0, 5).join(' ').replace(/[.,!?]+$/, '') || 'Real 3D Viral Reel';

  const characters: CharacterProfile[] = isAloo
    ? [
        {
          id: `char_${Date.now()}_0`,
          name: 'Aloo Bhai',
          role: 'Angry Cute Hero',
          gender: 'Male',
          outfit: 'Golden crispy potato skin, tiny kitchen towel',
          hair: 'Expressive angry eyebrows',
          accessories: 'Big Pixar 3D eyes',
          expression: 'Shocked',
          animation: 'Talking',
          consistencySeed: 'ALOO-3D-01',
          promptDescription: 'Pixar-style glossy 3D potato character in warm Indian kitchen.',
          imageUrl: reelArt.aloo,
        },
        {
          id: `char_${Date.now()}_1`,
          name: 'Cool Baigan',
          role: 'Swag Rival',
          gender: 'Male',
          outfit: 'Shiny deep-purple eggplant body',
          hair: 'Green leafy crown',
          accessories: 'Reflective golden aviator sunglasses',
          expression: 'Smirking',
          animation: 'Talking',
          consistencySeed: 'BAIGAN-3D-02',
          promptDescription: 'Confident shiny 3D purple eggplant wearing cool sunglasses.',
          imageUrl: reelArt.aloo,
        },
      ]
    : isTamatar
      ? [
          {
            id: `char_${Date.now()}_0`,
            name: 'Drama Tamatar',
            role: 'Emotional Comedy',
            gender: 'Male',
            outfit: 'Glossy plump red tomato',
            hair: 'Fresh green stem',
            accessories: 'Sparkling comedy tear drops',
            expression: 'Laugh-Crying',
            animation: 'Talking',
            consistencySeed: 'TAMATAR-3D-01',
            promptDescription: 'Expressive red 3D tomato character laughing and crying dramatically.',
            imageUrl: reelArt.tamatar,
          },
          {
            id: `char_${Date.now()}_1`,
            name: 'Cheeky Pyaaz',
            role: 'Roast Master',
            gender: 'Male',
            outfit: 'Shiny magenta-purple onion',
            hair: 'Green sprouts',
            accessories: 'Colorful desi neck bandana',
            expression: 'Cheeky',
            animation: 'Talking',
            consistencySeed: 'PYAAZ-3D-02',
            promptDescription: 'Mischievous 3D purple onion character wearing tiny bandana.',
            imageUrl: reelArt.tamatar,
          },
        ]
      : [
          {
            id: `char_${Date.now()}_0`,
            name: isTiger ? 'Neon Sheru' : 'Hero 3D',
            role: 'Lead 3D Star',
            gender: 'Male',
            outfit: isTiger ? 'Photorealistic Bengal tiger cub fur' : 'Glossy Pixar 3D character',
            hair: 'Crisp studio lighting rim',
            accessories: isTiger ? 'Glowing electric-blue wireless headphones' : 'Expressive cinematic eyes',
            expression: 'Intense',
            animation: 'Talking',
            consistencySeed: 'REAL3D-01',
            promptDescription: `Hyper-detailed 4K 3D cinematic character: ${cleanPrompt}`,
            imageUrl: heroImage,
          },
        ];

  const scripts = isAloo
    ? isHi
      ? [
          { title: 'Kitchen Argument Hook', line: 'Oye Baigan! Sabzi ka asli raja sirf main hoon!', sfx: 'comedy_bounce' as SfxKind },
          { title: 'Baigan Swag Reply', line: 'Chashma utaar ke dekh Aloo, har badi party mein sirf mera bharta chalta hai!', sfx: 'funny_boing' as SfxKind },
          { title: 'Savage Roast', line: 'Aur tere bina? Fries, samosa, tikki sab band ho jayega bro!', sfx: 'desi_beat' as SfxKind },
          { title: 'Paneer Twist Climax', line: 'Tabhi Paneer bola: ladna band karo, aaj shaadi mein dono mere side character ho!', sfx: 'cinematic_boom' as SfxKind },
          { title: 'Comment CTA', line: 'Comment karo: Team Aloo ya Team Baigan?', sfx: 'comedy_bounce' as SfxKind },
        ]
      : [
          { title: 'Kitchen Hook', line: 'Hey Eggplant! Everyone knows Potato is the real king of the kitchen!', sfx: 'comedy_bounce' as SfxKind },
          { title: 'Cool Eggplant Reply', line: 'Put the shades on, bro — my smoky roast runs every dinner table!', sfx: 'funny_boing' as SfxKind },
          { title: 'Fast Counter', line: 'Oh yeah? Without me there are no fries, no burgers, no crunch!', sfx: 'desi_beat' as SfxKind },
          { title: 'Plot Twist', line: 'Then Cheese walked in: chill guys, tonight both of you are side dishes!', sfx: 'cinematic_boom' as SfxKind },
          { title: 'CTA Outro', line: 'Comment below: Team Potato or Team Eggplant?', sfx: 'comedy_bounce' as SfxKind },
        ]
    : isTamatar
      ? isHi
        ? [
            { title: 'Crying Hook', line: 'Pyaaz bhai... log tere kaarne se nahi, meri mehangai dekh ke ro rahe hain!', sfx: 'comedy_bounce' as SfxKind },
            { title: 'Pyaaz Roast', line: 'Abe o laal Tamatar! Pehle apna bhaav ₹200 se neeche laa!', sfx: 'funny_boing' as SfxKind },
            { title: 'Kitchen Shock', line: 'Par asli darr toh mixer grinder se hai jab chutney banne ka time aata hai!', sfx: 'cinematic_boom' as SfxKind },
            { title: 'Share Outro', line: 'Us dost ko share karo jo pyaaz kaatte hi rone lagta hai!', sfx: 'desi_beat' as SfxKind },
          ]
        : [
            { title: 'Crying Hook', line: 'Onion bro, why are you laughing when I am the one crying?', sfx: 'comedy_bounce' as SfxKind },
            { title: 'Onion Roast', line: 'Relax Tomato, at least I make people cry for free!', sfx: 'funny_boing' as SfxKind },
            { title: 'Blender Twist', line: 'Wait — who just plugged in the kitchen blender?!', sfx: 'cinematic_boom' as SfxKind },
            { title: 'Share Outro', line: 'Tag that friend who always cries chopping onions!', sfx: 'desi_beat' as SfxKind },
          ]
      : isHi
        ? [
            { title: '4K Cinematic Hook', line: `${shortTitle}... duniya ke rules se alag chalne ka waqt aa gaya!`, sfx: 'cinematic_boom' as SfxKind },
            { title: 'Deep Punchline', line: 'Bheed mein sirf awaaz hoti hai... asli power khamoshi se aati hai.', sfx: 'suspense_pulse' as SfxKind },
            { title: 'Power Reveal', line: 'Jo log aaj hans rahe hain, kal wahi tera naam search karenge!', sfx: 'desi_beat' as SfxKind },
            { title: 'Save & Follow', line: 'Save kar lo aur follow karo roz naye 4K AI reels ke liye!', sfx: 'cinematic_boom' as SfxKind },
          ]
        : [
            { title: '4K Cinematic Hook', line: `When ${shortTitle} happens, nobody sees the real twist coming.`, sfx: 'cinematic_boom' as SfxKind },
            { title: 'Rising Power', line: 'Noise lives in the crowd. Real focus is built in silence.', sfx: 'suspense_pulse' as SfxKind },
            { title: 'Final Reveal', line: 'Watch them clap tomorrow for what they doubted today.', sfx: 'desi_beat' as SfxKind },
            { title: 'Follow CTA', line: 'Save this 4K reel and drop a 🔥 in the comments!', sfx: 'cinematic_boom' as SfxKind },
          ];

  const scenes: SceneItem[] = Array.from({ length: targetScenes }).map((_, idx) => {
    const cue = scripts[idx % scripts.length];
    const speaker = characters[idx % characters.length];
    const artPool = [heroImage, reelArt.aloo, reelArt.tamatar, reelArt.tiger];
    const sceneImg = idx === 0 ? heroImage : (isAloo || isTamatar || isTiger ? heroImage : artPool[idx % artPool.length]);

    const omniPrompt = `Ultra-detailed 4K 3D Pixar-style animated reel shot ${idx + 1}. ${cleanPrompt}. Action: ${cue.title}. Character "${speaker.name}" lip-syncing expressively while saying "${cue.line}". Smooth cinematic camera push-in, rich bokeh lighting, shallow depth of field, zero text, zero watermarks.`;
    const klingPrompt = `[KLING 2.0 3D MOTION] 9:16 vertical, 4K realistic 3D animation, ${params.quality} look. Scene: ${cue.title}. ${speaker.name} (${speaker.promptDescription}) performs expressive eyebrow raise, natural head bob, hand gestures, and lively lip-sync mouth motion. Dynamic handheld micro-zoom, warm volumetric rim light, 24fps smooth physics.`;
    const gptPrompt = `[GPT / SORA DIRECTOR SCRIPT] Viral 3-second retention shot ${idx + 1}: "${cue.line}". Voice direction: ${isTiger ? 'Deep Cinematic' : 'Funny high-energy Indian creator voice'}. SFX cue: ${cue.sfx}. On-screen bold animated captions synced word-by-word.`;

    return {
      id: `scene_${Date.now()}_${idx}`,
      index: idx + 1,
      title: cue.title,
      durationSec: perSceneSec,
      environmentPrompt: omniPrompt,
      cameraAction: idx === 0 ? 'Punch-in hook zoom' : idx % 2 === 1 ? 'Over-the-shoulder close-up' : 'Dramatic whip-zoom',
      videoPrompt: omniPrompt,
      klingPrompt,
      gptPrompt,
      subtitleText: cue.line,
      sfx: cue.sfx,
      dialogues: [
        {
          id: `dlg_${Date.now()}_${idx}_0`,
          characterName: speaker.name,
          voiceStyle: isTiger ? 'Deep Cinematic' : 'Funny',
          text: cue.line,
          emotion: isTiger ? 'Bold' : 'Funny',
        },
      ],
      imageUrl: sceneImg,
      mediaSource: 'reference_art',
      status: 'ready',
      speed: idx === 0 ? 1.05 : 1,
      filter: isTiger ? 'cyber_neon' : 'high_contrast',
      transition: idx === 0 ? 'zoom_in' : idx === 2 ? 'shake' : 'fade',
      textOverlay: idx === 0 ? (isAloo ? 'ALOO VS BAIGAN' : isTamatar ? 'PYAAZ VS TAMATAR' : '4K REAL AI') : undefined,
    };
  });

  const hashtags = isAloo
    ? ['#AlooBaigan', '#TalkingFood', '#ViralReel', '#3DAnimation', '#HindiComedy', '#HunterAI']
    : ['#RealAI', '#3DReels', '#4KVideo', '#ViralShorts', '#HunterAI', '#Trending'];

  return {
    id: `proj_${Date.now()}`,
    title: shortTitle.slice(0, 48),
    prompt: cleanPrompt,
    category: params.category,
    durationSec: params.durationSec,
    language: params.language,
    aspectRatio: params.aspectRatio,
    quality: params.quality,
    storyOutline: `Real 3D Viral Reel (${params.quality}): ${cleanPrompt}`,
    synopsis: isHi
      ? `Full 3D auto-edited viral reel ready hai! Isme ${scenes.length} talking scenes, Kling AI / Omni / GPT prompt packs, viral subtitles, ${musicPreset} audio preset, aur ${params.quality} MP4 export ready hai.`
      : `Auto-edited 3D viral reel with ${scenes.length} scenes, Kling/Omni/GPT multi-engine prompt packs, synced subtitles, music bed, and ${params.quality} MP4 export.`,
    characters,
    scenes,
    uploads: [],
    musicPreset,
    musicSource: 'procedural_wav',
    subtitleStyle: isTiger ? 'neon_cyber' : isHi ? 'hindi_bold' : 'mrbeast_yellow',
    subtitleUppercase: true,
    subtitlePosition: 'bottom',
    subtitleScale: 1.08,
    globalFilter: isTiger ? 'cyber_neon' : 'high_contrast',
    musicVolume: 0.35,
    voiceVolume: 1.0,
    social: {
      youtubeShortsTitle: `${shortTitle} | 🤣 Ending Miss Mat Karna! #Shorts`,
      youtubeDescription: `${cleanPrompt}\n\nCreated with HUNTER AI VIDEO MAKER (${params.quality}).\n${hashtags.join(' ')}`,
      instagramCaption: `${scenes[0]?.subtitleText || shortTitle}\n\n${hashtags.join(' ')}`,
      tiktokCaption: `${scenes[0]?.subtitleText || shortTitle} ${hashtags.slice(0, 4).join(' ')}`,
      hashtags,
      viralOpeningHook: scenes[0]?.subtitleText || shortTitle,
      thumbnailPrompt: `Ultra crisp 4K 3D Pixar-style viral thumbnail: ${cleanPrompt}`,
      thumbnailUrl: heroImage,
    },
    pipeline: [],
    createdAt: now,
    updatedAt: now,
    usedModel: 'hunter-3d-reel-engine',
  };
}

/** Smart Free AI Editing Assistant (Zero API Key — executes real CapCut-style edits directly!) */
export function applyAssistantEditCommand(
  command: string,
  project: StudioProject,
  selectedSceneId?: string
): {
  updatedProject: StudioProject;
  reply: string;
  shouldExport?: boolean;
  appliedActions: string[];
} {
  const lower = command.toLowerCase();
  let next: StudioProject = {
    ...project,
    scenes: project.scenes.map((s) => ({ ...s })),
  };
  const actions: string[] = [];
  let shouldExport = false;

  // Subtitle styles
  if (lower.includes('mrbeast') || lower.includes('beast') || lower.includes('yellow')) {
    next.subtitleStyle = 'mrbeast_yellow';
    actions.push('Beast Pop (Yellow) subtitle style');
  } else if (lower.includes('hormozi') || lower.includes('green box') || lower.includes('creator box')) {
    next.subtitleStyle = 'hormozi_box';
    actions.push('Creator Box subtitle style');
  } else if (lower.includes('neon') && (lower.includes('sub') || lower.includes('caption') || lower.includes('text'))) {
    next.subtitleStyle = 'neon_cyber';
    actions.push('Neon Glow subtitle style');
  } else if ((lower.includes('horror') || lower.includes('red') || lower.includes('blood')) && (lower.includes('sub') || lower.includes('caption') || lower.includes('text'))) {
    next.subtitleStyle = 'horror_flicker';
    actions.push('Horror Blood subtitle style');
  } else if (lower.includes('hindi') || lower.includes('desi') || lower.includes('purple')) {
    next.subtitleStyle = 'hindi_bold';
    actions.push('Desi Bold subtitle style');
  } else if (lower.includes('gradient')) {
    next.subtitleStyle = 'gradient_pop';
    actions.push('Viral Gradient subtitle style');
  } else if (lower.includes('typewriter') || lower.includes('story')) {
    next.subtitleStyle = 'typewriter';
    actions.push('Typewriter subtitle style');
  } else if (lower.includes('clean') || lower.includes('cinema')) {
    next.subtitleStyle = 'clean_cinema';
    actions.push('Cinema Clean subtitle style');
  }

  // Subtitle case & position & size
  if (lower.includes('uppercase') || lower.includes('caps') || lower.includes('bada letter')) {
    next.subtitleUppercase = true;
    actions.push('Captions set to UPPERCASE');
  } else if (lower.includes('lowercase') || lower.includes('normal case')) {
    next.subtitleUppercase = false;
    actions.push('Captions set to normal case');
  }
  if (lower.includes('center') || lower.includes('beech')) {
    next.subtitlePosition = 'center';
    actions.push('Subtitle position: Center');
  } else if (lower.includes('top') || lower.includes('upar')) {
    next.subtitlePosition = 'top';
    actions.push('Subtitle position: Top');
  } else if (lower.includes('bottom') || lower.includes('niche') || lower.includes('neeche')) {
    next.subtitlePosition = 'bottom';
    actions.push('Subtitle position: Bottom');
  }
  if (lower.includes('bigger') || lower.includes('bada')) {
    next.subtitleScale = Math.min(1.4, (next.subtitleScale || 1) + 0.15);
    actions.push('Subtitle size increased');
  } else if (lower.includes('smaller') || lower.includes('chota')) {
    next.subtitleScale = Math.max(0.75, (next.subtitleScale || 1) - 0.15);
    actions.push('Subtitle size decreased');
  }

  // Filters
  let chosenFilter: VideoFilterPreset | null = null;
  if (lower.includes('horror') && !lower.includes('sub') && !lower.includes('caption')) chosenFilter = 'horror_dark';
  if (lower.includes('cyber') || (lower.includes('neon') && lower.includes('filter'))) chosenFilter = 'cyber_neon';
  if (lower.includes('warm') || lower.includes('cinematic')) chosenFilter = 'warm_cinema';
  if (lower.includes('vhs') || lower.includes('vintage') || lower.includes('retro')) chosenFilter = 'vintage_vhs';
  if (lower.includes('black and white') || lower.includes('b&w') || lower.includes('noir')) chosenFilter = 'bw_noir';
  if (lower.includes('hdr') || lower.includes('punch') || lower.includes('bright')) chosenFilter = 'high_contrast';
  if (lower.includes('remove filter') || lower.includes('original filter') || lower.includes('normal filter')) chosenFilter = 'none';

  if (chosenFilter) {
    next.globalFilter = chosenFilter;
    next.scenes = next.scenes.map((s) => ({ ...s, filter: chosenFilter! }));
    actions.push(`Filter applied: ${chosenFilter.replace('_', ' ')}`);
  }

  // Transitions
  let chosenTrans: TransitionPreset | null = null;
  if (lower.includes('shake')) chosenTrans = 'shake';
  else if (lower.includes('zoom')) chosenTrans = 'zoom_in';
  else if (lower.includes('fade')) chosenTrans = 'fade';
  else if (lower.includes('glitch')) chosenTrans = 'glitch';
  else if (lower.includes('hard cut') || lower.includes('normal cut')) chosenTrans = 'cut';

  if (chosenTrans) {
    next.scenes = next.scenes.map((s) => ({ ...s, transition: chosenTrans! }));
    actions.push(`Transition set: ${chosenTrans.replace('_', ' ')}`);
  }

  // Speed
  const speedMatch = lower.match(/(\d(?:\.\d)?)\s*x/);
  if (speedMatch) {
    const sp = Math.max(0.5, Math.min(2, parseFloat(speedMatch[1])));
    next.scenes = next.scenes.map((s) =>
      !selectedSceneId || s.id === selectedSceneId || lower.includes('sab') || lower.includes('all')
        ? { ...s, speed: sp }
        : s
    );
    actions.push(`Speed set to ${sp}x`);
  } else if (lower.includes('slow mo') || lower.includes('slow motion') || lower.includes('dheema')) {
    next.scenes = next.scenes.map((s) => ({ ...s, speed: 0.7 }));
    actions.push('Slow motion (0.7x) applied');
  } else if (lower.includes('fast') || lower.includes('tez')) {
    next.scenes = next.scenes.map((s) => ({ ...s, speed: 1.4 }));
    actions.push('Fast pace (1.4x) applied');
  }

  // Aspect ratio
  if (lower.includes('9:16') || lower.includes('vertical') || lower.includes('shorts') || lower.includes('reels')) {
    next.aspectRatio = '9:16';
    actions.push('Aspect ratio: 9:16 Vertical');
  } else if (lower.includes('16:9') || lower.includes('landscape') || lower.includes('youtube')) {
    next.aspectRatio = '16:9';
    actions.push('Aspect ratio: 16:9 Landscape');
  } else if (lower.includes('1:1') || lower.includes('square')) {
    next.aspectRatio = '1:1';
    actions.push('Aspect ratio: 1:1 Square');
  }

  // Audio volume
  if (lower.includes('music') && (lower.includes('kam') || lower.includes('low') || lower.includes('slow') || lower.includes('quiet'))) {
    next.musicVolume = 0.15;
    actions.push('Music volume lowered to 15%');
  } else if (lower.includes('music') && (lower.includes('badha') || lower.includes('high') || lower.includes('loud'))) {
    next.musicVolume = 0.75;
    actions.push('Music volume raised to 75%');
  } else if (lower.includes('mute music')) {
    next.musicVolume = 0;
    actions.push('Music muted');
  }

  // Custom overlay text
  const overlayMatch = command.match(/(?:overlay|sticker|text laga do|likh do)\s+["']?([^"']+)["']?/i);
  if (overlayMatch && overlayMatch[1]) {
    const txt = overlayMatch[1].trim();
    const targetId = selectedSceneId || next.scenes[0]?.id;
    next.scenes = next.scenes.map((s) => (s.id === targetId ? { ...s, textOverlay: txt } : s));
    actions.push(`Text overlay added: "${txt}"`);
  }

  // Quick Viral Preset
  if (lower.includes('viral edit') || lower.includes('capcut style') || lower.includes('auto edit') || lower.includes('mast edit')) {
    next.subtitleStyle = 'mrbeast_yellow';
    next.subtitleUppercase = true;
    next.subtitlePosition = 'center';
    next.subtitleScale = 1.15;
    next.globalFilter = 'high_contrast';
    next.scenes = next.scenes.map((s, idx) => ({
      ...s,
      filter: 'high_contrast',
      transition: idx % 2 === 0 ? 'zoom_in' : 'shake',
      speed: 1.1,
    }));
    actions.push('Full CapCut-style Viral Edit applied (Beast Pop + HDR + Zoom/Shake + 1.1x)');
  }

  // Export
  if (lower.includes('export') || lower.includes('download') || lower.includes('mp4 bana')) {
    shouldExport = true;
    actions.push('Starting MP4 export');
  }

  const reply =
    actions.length > 0
      ? `Done! Maine apply kar diya:\n• ${actions.join('\n• ')}\nPreview player mein abhi check karo — kuch aur change bolna ho to likho ya bolo!`
      : `Samjha! Aise commands bol sakte ho:\n• "viral edit kar do"\n• "horror filter laga do"\n• "yellow pop subtitle center me"\n• "speed 1.5x kar do"\n• "shake transition daalo"\n• "music kam karo"\n• "9:16 vertical kar do"\n• "export mp4"`;

  return { updatedProject: next, reply, shouldExport, appliedActions: actions };
}

/** Smart Free Conversational Chatbot (Zero API Key — asks questions & guides the creator!) */
export function generateFreeChatbotReply(
  userText: string,
  historyCount: number
): { reply: string; suggestedAction?: 'create_horror' | 'create_funny' | 'open_editor' | 'add_character' } {
  const lower = userText.toLowerCase();

  if (lower.includes('horror') || lower.includes('bhoot') || lower.includes('scary') || lower.includes('school')) {
    return {
      reply:
        'Zabardast horror idea hai! 👻 Isme 3 second ka hook rakho ("Raat ke 12 baje..."), Horror Dark filter + Horror Blood subtitle + Shake transition mast lagega.\n\nMujhe batao:\n1. Kitne second ki video chahiye (15s / 30s / 60s)?\n2. Language Hindi, Hinglish ya English?\n3. Kya main ye project abhi ready kar du?',
      suggestedAction: 'create_horror',
    };
  }
  if (lower.includes('funny') || lower.includes('comedy') || lower.includes('noob') || lower.includes('has')) {
    return {
      reply:
        'Haha super viral vibe! 😂 Funny videos ke liye **Beast Pop (Yellow)** subtitle, fast `1.15x` speed, aur Zoom transitions best retention dete hain.\n\nMain Characters ka naam aur twist kya rakhoon? Ya bol do "abhi video bana do"!',
      suggestedAction: 'create_funny',
    };
  }
  if (lower.includes('edit') || lower.includes('subtitle') || lower.includes('capcut') || lower.includes('filter')) {
    return {
      reply:
        'Bilkul! Video Editor mein jaake aap **8 viral CapCut-style subtitles** (Beast Pop, Creator Box, Neon Glow, Horror Blood, Desi Bold, Viral Gradient), filters, transitions, speed aur apni uploaded photos/videos sab edit kar sakte ho — wahan ek **AI Editing Assistant** bhi hai jisko Hindi/English mein bolke edit karwa sakte ho!',
      suggestedAction: 'open_editor',
    };
  }
  if (lower.includes('character') || lower.includes('photo') || lower.includes('upload') || lower.includes('video')) {
    return {
      reply:
        'Aap **Create Video** ya **Characters & Upload** tab mein apne phone se **photo, video (MP4/WebM), aur music (MP3/WAV)** seedha upload kar sakte ho! Upload ki hui files direct scene timeline aur character cards mein add ho jati hain — bilkul FREE, zero API!',
      suggestedAction: 'add_character',
    };
  }
  if (lower.includes('apk') || lower.includes('download') || lower.includes('phone') || lower.includes('install')) {
    return {
      reply:
        'Direct Android Chrome mein app install karne ke liye upar **"Install App"** button dabao (ya Chrome ke 3-dots menu → **Add to Home screen / Install app**). Ye aapke phone par full-screen native app icon ki tarah save ho jayega — bina PC/laptop ke, bilkul free!',
    };
  }
  if (historyCount <= 2 || lower.includes('hi') || lower.includes('hello') || lower.includes('idea')) {
    return {
      reply:
        'Hello! Main **Hunter AI Assistant** hoon — bilkul free, bina login aur bina API ke! 🔥\n\nBatao aaj kaisi viral video banani hai?\n• Horror story (school / 3 AM / elevator)?\n• Funny Noob vs Pro?\n• Brookhaven drama / Rich vs Poor?\n• Ya aapke phone se uploaded photo/video edit karni hai?',
    };
  }
  return {
    reply:
      `Mast idea hai: "${userText.slice(0, 80)}"!\n\nBatao is video ke liye:\n1. **Language:** Hinglish, Hindi ya English?\n2. **Duration:** 15s, 30s ya 60s?\n3. **Style:** Horror Dark, Cyber Neon ya CapCut Viral Pop?\n\nAap mic dabake bol bhi sakte ho ya upar se apni photo/video upload karke mujhe de sakte ho!`,
  };
}
