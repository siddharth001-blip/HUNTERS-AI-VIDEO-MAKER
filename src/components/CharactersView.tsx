import { useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  ScanEye,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import { readFileAsDataUrl } from '../lib/audioUtils';
import { IMAGE_ASPECT_RATIOS } from '../lib/constants';
import type {
  ApiErrorPayload,
  AspectRatioImage,
  CharacterAnimation,
  CharacterProfile,
  StudioProject,
  UploadedMediaAsset,
} from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

interface CharactersViewProps {
  project: StudioProject | null;
  onUpdateProject: (next: StudioProject) => void;
  onCreateStarterProject: () => StudioProject;
}

const ANIMATION_MODES: CharacterAnimation[] = [
  'Walking',
  'Running',
  'Jumping',
  'Talking',
  'Idle',
  'Surprised',
];

export function CharactersView({
  project,
  onUpdateProject,
  onCreateStarterProject,
}: CharactersViewProps) {
  const [selectedAspect, setSelectedAspect] = useState<AspectRatioImage>('1:1');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);

  // Per-character photo upload refs
  const [uploadTargetCharId, setUploadTargetCharId] = useState<string | null>(null);
  const charPhotoRef = useRef<HTMLInputElement | null>(null);
  const mediaVaultRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingVault, setIsUploadingVault] = useState(false);

  // Image Studio freeform prompt (optional Cloud)
  const [customImgPrompt, setCustomImgPrompt] = useState(
    'A heroic blocky 3D Roblox-style character wearing a sleek obsidian hoodie with glowing electric blue trims, dramatic studio rim lighting, sharp plastic block geometry, no text'
  );
  const [customImgUrl, setCustomImgUrl] = useState<string | null>(null);

  // Image Analyzer (optional Cloud gemini-4-neon)
  const [analyzePreview, setAnalyzePreview] = useState<string | null>(null);
  const [analyzeMime, setAnalyzeMime] = useState('image/jpeg');
  const [analyzeInstruction, setAnalyzeInstruction] = useState(
    'Analyze this image and turn it into a blocky 3D character sheet, outfit details, environment prompt, and viral opening scene idea.'
  );
  const [analyzeResult, setAnalyzeResult] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const characters = project?.characters || [];
  const uploads = project?.uploads || [];

  const handleUploadCharPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetCharId) return;
    setError(null);
    setBusyId(`upload_${uploadTargetCharId}`);
    try {
      const targetProj = project || onCreateStarterProject();
      const dataUrl = await readFileAsDataUrl(file);
      const res = await studioApi.uploadMedia({
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        dataUrl,
      });
      onUpdateProject({
        ...targetProj,
        uploads: [...(targetProj.uploads || []), res.asset],
        characters: targetProj.characters.map((c) =>
          c.id === uploadTargetCharId ? { ...c, imageUrl: res.asset.url } : c
        ),
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Character photo upload failed.');
    } finally {
      setBusyId(null);
      setUploadTargetCharId(null);
      if (charPhotoRef.current) charPhotoRef.current.value = '';
    }
  };

  const handleVaultUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setIsUploadingVault(true);
    try {
      const targetProj = project || onCreateStarterProject();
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
      const firstAudio = added.find((a) => a.kind === 'audio');
      onUpdateProject({
        ...targetProj,
        uploads: [...(targetProj.uploads || []), ...added],
        musicTrackUrl: firstAudio ? firstAudio.url : targetProj.musicTrackUrl,
        musicSource: firstAudio ? 'user_upload' : targetProj.musicSource,
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsUploadingVault(false);
      if (mediaVaultRef.current) mediaVaultRef.current.value = '';
    }
  };

  const handleGenerateCharImage = async (char: CharacterProfile) => {
    if (!project) return;
    setError(null);
    setBusyId(char.id);
    try {
      const prompt = `Full-body blocky 3D game character render inspired by Roblox avatars. Name: ${char.name} (${char.gender}, ${char.role}). Outfit: ${char.outfit}. Hair: ${char.hair}. Accessories: ${char.accessories}. Expression: ${char.expression}. Pose/action: ${char.animation}. Consistency seed: ${char.consistencySeed}. ${char.promptDescription}. Crisp studio lighting on dark obsidian backdrop, sharp geometric plastic surfaces, no text, no watermarks.`;
      const res = await studioApi.generateImage({
        prompt,
        aspectRatio: selectedAspect,
        imageSize,
        prefix: `char_${char.name.replace(/\s+/g, '_')}`,
      });
      onUpdateProject({
        ...project,
        characters: project.characters.map((c) =>
          c.id === char.id
            ? { ...c, imageUrl: res.imageUrl, imageAspectRatio: selectedAspect }
            : c
        ),
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Character image generation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateCustomImage = async () => {
    if (!customImgPrompt.trim()) return;
    setError(null);
    setBusyId('custom_img');
    try {
      const res = await studioApi.generateImage({
        prompt: customImgPrompt.trim(),
        aspectRatio: selectedAspect,
        imageSize,
        prefix: 'studio_art',
      });
      setCustomImgUrl(res.imageUrl);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Image generation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCharacter = () => {
    const targetProj = project || onCreateStarterProject();
    const newChar: CharacterProfile = {
      id: `char_${Date.now()}`,
      name: `Player ${targetProj.characters.length + 1}`,
      role: 'Supporting',
      gender: 'Male',
      outfit: 'Black streetwear hoodie with neon purple stripes',
      hair: 'Spiky dark hair',
      accessories: 'Glowing visor glasses',
      expression: 'Determined',
      animation: 'Walking',
      consistencySeed: `FREE-${Math.floor(1000 + Math.random() * 9000)}`,
      promptDescription: 'Consistent blocky 3D character proportions and clean matte-gloss toy textures',
    };
    onUpdateProject({ ...targetProj, characters: [...targetProj.characters, newChar] });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzeMime(file.type || 'image/jpeg');
    const url = await readFileAsDataUrl(file);
    setAnalyzePreview(url);
    setAnalyzeResult(null);
  };

  const handleAnalyzeImage = async () => {
    if (!analyzePreview) return;
    setError(null);
    setIsAnalyzing(true);
    try {
      const res = await studioApi.analyzeImage({
        imageBase64: analyzePreview,
        mimeType: analyzeMime,
        instruction: analyzeInstruction,
      });
      setAnalyzeResult(res.analysis);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Image analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 space-y-8">
      <input
        ref={charPhotoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadCharPhoto}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Characters & Upload
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Apne phone se custom character photo, video clip, ya music bilkul FREE upload karo — aur optionally Cloud Gemini tools use karo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isUploadingVault}
            onClick={() => mediaVaultRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-50"
          >
            {isUploadingVault ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Upload Photo / Video / Audio
          </button>
          <input
            ref={mediaVaultRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={handleVaultUpload}
          />
          <button
            type="button"
            onClick={handleAddCharacter}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-semibold text-zinc-200 hover:bg-white/5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Character
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {/* Uploaded Files Gallery (Free!) */}
      {uploads.length > 0 && (
        <section className="studio-surface rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">
            Uploaded Media Files ({uploads.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {uploads.map((asset) => (
              <div
                key={asset.id}
                className="rounded-lg overflow-hidden border border-white/10 bg-[#030712] flex flex-col"
              >
                <div className="h-28 w-full bg-black flex items-center justify-center overflow-hidden">
                  {asset.kind === 'image' && (
                    <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                  )}
                  {asset.kind === 'video' && (
                    <video src={asset.url} className="w-full h-full object-cover" />
                  )}
                  {asset.kind === 'audio' && (
                    <Music className="w-8 h-8 text-emerald-400" />
                  )}
                </div>
                <div className="p-2 flex items-center justify-between gap-2 text-[11px] text-zinc-300">
                  <span className="truncate flex items-center gap-1">
                    {asset.kind === 'image' && <ImageIcon className="w-3 h-3 text-sky-400 shrink-0" />}
                    {asset.kind === 'video' && <Video className="w-3 h-3 text-sky-400 shrink-0" />}
                    {asset.kind === 'audio' && <Music className="w-3 h-3 text-emerald-400 shrink-0" />}
                    <span className="truncate">{asset.name}</span>
                  </span>
                  {project && (
                    <button
                      type="button"
                      aria-label="Remove file"
                      onClick={() =>
                        onUpdateProject({
                          ...project,
                          uploads: (project.uploads || []).filter((u) => u.id !== asset.id),
                        })
                      }
                      className="text-zinc-500 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Project Character Sheet */}
      {project && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Cast for “{project.title}”
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {characters.map((char) => (
              <div key={char.id} className="studio-surface rounded-xl p-4 flex flex-col sm:flex-row gap-4">
                <div className="w-full sm:w-36 h-44 sm:h-auto shrink-0 rounded-lg overflow-hidden bg-[#040b18] border border-white/10 flex flex-col items-center justify-center">
                  {char.imageUrl ? (
                    <img
                      src={char.imageUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-3 text-center">
                      <Camera className="w-6 h-6 text-zinc-600 mx-auto mb-1.5" />
                      <div className="text-[11px] font-mono text-zinc-500">{char.consistencySeed}</div>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <input
                        value={char.name}
                        onChange={(e) =>
                          onUpdateProject({
                            ...project,
                            characters: project.characters.map((c) =>
                              c.id === char.id ? { ...c, name: e.target.value } : c
                            ),
                          })
                        }
                        className="bg-transparent font-display text-base font-semibold text-white focus:outline-none w-full"
                      />
                      <div className="text-xs text-zinc-400">
                        {char.gender} · {char.role} · {char.consistencySeed}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete character"
                      onClick={() =>
                        onUpdateProject({
                          ...project,
                          characters: project.characters.filter((c) => c.id !== char.id),
                        })
                      }
                      className="text-zinc-500 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      value={char.outfit}
                      onChange={(e) =>
                        onUpdateProject({
                          ...project,
                          characters: project.characters.map((c) =>
                            c.id === char.id ? { ...c, outfit: e.target.value } : c
                          ),
                        })
                      }
                      placeholder="Outfit"
                      className="col-span-2 rounded bg-[#030712] border border-white/10 px-2.5 py-1.5 text-zinc-200"
                    />
                    <input
                      value={char.hair}
                      onChange={(e) =>
                        onUpdateProject({
                          ...project,
                          characters: project.characters.map((c) =>
                            c.id === char.id ? { ...c, hair: e.target.value } : c
                          ),
                        })
                      }
                      placeholder="Hair"
                      className="rounded bg-[#030712] border border-white/10 px-2.5 py-1.5 text-zinc-200"
                    />
                    <select
                      value={char.animation}
                      onChange={(e) =>
                        onUpdateProject({
                          ...project,
                          characters: project.characters.map((c) =>
                            c.id === char.id
                              ? { ...c, animation: e.target.value as CharacterAnimation }
                              : c
                          ),
                        })
                      }
                      className="rounded bg-[#030712] border border-white/10 px-2 py-1.5 text-zinc-200"
                    >
                      {ANIMATION_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === `upload_${char.id}`}
                      onClick={() => {
                        setUploadTargetCharId(char.id);
                        charPhotoRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-xs font-semibold text-emerald-100 hover:bg-emerald-600/40 disabled:opacity-50"
                    >
                      {busyId === `upload_${char.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload Photo (Free)
                    </button>

                    <button
                      type="button"
                      disabled={busyId === char.id}
                      onClick={() => handleGenerateCharImage(char)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/25 border border-sky-500/40 text-xs font-medium text-white hover:bg-blue-600/40 disabled:opacity-50"
                    >
                      {busyId === char.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      Cloud Render
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Optional Cloud Generator Controls */}
      <section className="studio-surface rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Optional Cloud AI Character & Scene Generator
            </h2>
            <p className="text-xs text-zinc-400">
              Uses Nano Banana 3 (requires paid GEMINI_API_KEY billing).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#030712] border border-white/10">
            {IMAGE_ASPECT_RATIOS.map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setSelectedAspect(ar)}
                className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                  selectedAspect === ar
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {ar}
              </button>
            ))}
            <select
              value={imageSize}
              onChange={(e) => setImageSize(e.target.value as '1K' | '2K' | '4K')}
              className="rounded bg-[#08142a] border border-white/10 px-2 py-1 text-[11px] font-mono text-white ml-1"
            >
              <option value="1K">1K</option>
              <option value="2K">2K</option>
              <option value="4K">4K</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <textarea
            rows={2}
            value={customImgPrompt}
            onChange={(e) => setCustomImgPrompt(e.target.value)}
            className="flex-1 rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400/60"
          />
          <button
            type="button"
            disabled={busyId === 'custom_img'}
            onClick={handleGenerateCustomImage}
            className="btn-shimmer inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-semibold text-white glow-primary whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {busyId === 'custom_img' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
            Generate Asset
          </button>
        </div>

        {customImgUrl && (
          <div className="rounded-xl overflow-hidden border border-white/15 bg-black max-w-xl">
            <img
              src={customImgUrl}
              alt="Generated custom character asset"
              referrerPolicy="no-referrer"
              className="w-full h-auto"
            />
          </div>
        )}
      </section>

      {/* Reference Image Analyzer (Optional Cloud gemini-4-neon) */}
      <section className="studio-surface rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <ScanEye className="w-5 h-5 text-sky-400" />
              Reference Image Analyzer (Cloud)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Upload any screenshot or photo. Gemini 4 Neon extracts outfits, lighting, and prompts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-zinc-200 hover:bg-white/5"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Photo
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-5">
            {analyzePreview ? (
              <img
                src={analyzePreview}
                alt="Uploaded reference"
                className="w-full max-h-72 object-contain rounded-lg border border-white/15 bg-black"
              />
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full h-44 rounded-lg border border-dashed border-white/20 bg-[#030712] hover:border-sky-400/50 transition-colors flex flex-col items-center justify-center text-zinc-400 gap-2"
              >
                <Upload className="w-6 h-6" />
                <span className="text-xs">Choose an image to analyze</span>
              </button>
            )}
          </div>
          <div className="md:col-span-7 space-y-3">
            <textarea
              rows={2}
              value={analyzeInstruction}
              onChange={(e) => setAnalyzeInstruction(e.target.value)}
              className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400/60"
            />
            <button
              type="button"
              disabled={!analyzePreview || isAnalyzing}
              onClick={handleAnalyzeImage}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600/25 border border-sky-400/40 text-xs font-semibold text-white hover:bg-sky-600/40 disabled:opacity-50"
            >
              {isAnalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanEye className="w-3.5 h-3.5" />}
              Analyze with Gemini 4 Neon
            </button>
            {analyzeResult && (
              <div className="rounded-lg border border-white/10 bg-[#030712] p-3.5 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                {analyzeResult}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
