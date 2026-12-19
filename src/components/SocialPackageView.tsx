import { useState } from 'react';
import { Check, Copy, Image as ImageIcon, Loader2, Share2 } from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import { IMAGE_ASPECT_RATIOS } from '../lib/constants';
import type { ApiErrorPayload, AspectRatioImage, StudioProject } from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

interface SocialPackageViewProps {
  project: StudioProject | null;
  onUpdateProject: (next: StudioProject) => void;
  onGoCreate: () => void;
}

export function SocialPackageView({ project, onUpdateProject, onGoCreate }: SocialPackageViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [thumbAspect, setThumbAspect] = useState<AspectRatioImage>('9:16');
  const [isGeneratingThumb, setIsGeneratingThumb] = useState(false);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);

  if (!project) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <Share2 className="w-10 h-10 text-zinc-600 mx-auto" />
        <h2 className="font-display text-2xl font-semibold text-white">No social package yet</h2>
        <p className="text-sm text-zinc-400">
          Generate a video project to automatically receive YouTube Shorts titles, descriptions, Instagram Reels captions, TikTok captions, viral hooks, hashtags, and thumbnail prompts.
        </p>
        <button
          onClick={onGoCreate}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-sm font-semibold text-white"
        >
          Create Video
        </button>
      </div>
    );
  }

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setError('Clipboard access unavailable in this browser.');
    }
  };

  const handleGenerateThumbnail = async () => {
    setError(null);
    setIsGeneratingThumb(true);
    try {
      const res = await studioApi.generateImage({
        prompt: `${project.social.thumbnailPrompt}. High-contrast viral YouTube Shorts thumbnail, blocky 3D Roblox-style characters, dramatic neon purple and electric blue rim lighting, expressive reaction face, ultra crisp, no watermark, no text clutter.`,
        aspectRatio: thumbAspect,
        imageSize: '1K',
        prefix: 'thumb',
      });
      onUpdateProject({
        ...project,
        social: {
          ...project.social,
          thumbnailUrl: res.imageUrl,
          thumbnailAspectRatio: thumbAspect,
        },
      });
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Thumbnail generation failed.');
    } finally {
      setIsGeneratingThumb(false);
    }
  };

  const fields = [
    { key: 'hook', label: 'Viral Opening Hook (0–3s)', value: project.social.viralOpeningHook },
    { key: 'ytTitle', label: 'YouTube Shorts Title', value: project.social.youtubeShortsTitle },
    { key: 'ytDesc', label: 'YouTube Description', value: project.social.youtubeDescription },
    { key: 'ig', label: 'Instagram Reels Caption', value: project.social.instagramCaption },
    { key: 'tt', label: 'TikTok Caption', value: project.social.tiktokCaption },
    {
      key: 'tags',
      label: 'Hashtags',
      value: project.social.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Automatic Social Media Package
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Ready-to-publish copy and thumbnail studio for “{project.title}”.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            copy(
              'all',
              fields.map((f) => `${f.label}:\n${f.value}`).join('\n\n')
            )
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/15 text-xs font-semibold text-white hover:bg-white/5"
        >
          {copiedKey === 'all' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedKey === 'all' ? 'Copied All' : 'Copy Full Package'}
        </button>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {fields.map((f) => (
            <div key={f.key} className="studio-surface rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-300">{f.label}</span>
                <button
                  type="button"
                  onClick={() => copy(f.key, f.value)}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
                >
                  {copiedKey === f.key ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed">
                {f.value}
              </p>
            </div>
          ))}
        </div>

        {/* Thumbnail Generator */}
        <div className="lg:col-span-5 studio-surface rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Thumbnail Studio</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Generated with Nano Banana 3 using your chosen aspect ratio.
            </p>
          </div>

          <div className="flex flex-wrap gap-1">
            {IMAGE_ASPECT_RATIOS.map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setThumbAspect(ar)}
                className={`px-2 py-1 rounded text-xs font-mono ${
                  thumbAspect === ar
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                {ar}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={project.social.thumbnailPrompt}
            onChange={(e) =>
              onUpdateProject({
                ...project,
                social: { ...project.social, thumbnailPrompt: e.target.value },
              })
            }
            className="w-full rounded-lg bg-[#030712] border border-white/15 px-3 py-2 text-xs text-white"
          />

          <button
            type="button"
            disabled={isGeneratingThumb}
            onClick={handleGenerateThumbnail}
            className="btn-shimmer w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-semibold text-white glow-primary disabled:opacity-50"
          >
            {isGeneratingThumb ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
            Generate {thumbAspect} Thumbnail
          </button>

          {project.social.thumbnailUrl && (
            <div className="space-y-2">
              <img
                src={project.social.thumbnailUrl}
                alt="Generated video thumbnail"
                referrerPolicy="no-referrer"
                className="w-full rounded-lg border border-white/15 bg-black"
              />
              <a
                href={project.social.thumbnailUrl}
                download="hunter_roblox_thumbnail.png"
                className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300"
              >
                Download Thumbnail
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
