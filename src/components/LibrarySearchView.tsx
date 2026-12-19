import { useState } from 'react';
import { FolderOpen, Loader2, Search, Trash2 } from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import { SEARCHABLE_BLUEPRINTS } from '../lib/constants';
import type { ApiErrorPayload, StudioProject } from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

interface LibrarySearchViewProps {
  projects: StudioProject[];
  activeProjectId?: string;
  onOpenProject: (project: StudioProject) => void;
  onDeleteProject: (id: string) => void;
  onUseTemplatePrompt: (prompt: string, category: string) => void;
}

export function LibrarySearchView({
  projects,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
  onUseTemplatePrompt,
}: LibrarySearchViewProps) {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [searchUsedModel, setSearchUsedModel] = useState<string | null>(null);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setScores({});
      setSearchUsedModel(null);
      return;
    }
    setError(null);
    setIsSearching(true);
    try {
      const items = [
        ...projects.map((p) => ({
          id: `proj:${p.id}`,
          text: `${p.title} ${p.category} ${p.prompt} ${p.synopsis}`,
        })),
        ...SEARCHABLE_BLUEPRINTS.map((bp) => ({
          id: `bp:${bp.id}`,
          text: `${bp.title} ${bp.category} ${bp.description} ${bp.tags.join(' ')}`,
        })),
      ];
      const res = await studioApi.semanticSearch({ query: query.trim(), items });
      const map: Record<string, number> = {};
      for (const r of res.results) {
        map[r.id] = r.score;
      }
      setScores(map);
      setSearchUsedModel(res.model);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  const sortedProjects = [...projects].sort((a, b) => {
    if (Object.keys(scores).length > 0) {
      return (scores[`proj:${b.id}`] ?? -1) - (scores[`proj:${a.id}`] ?? -1);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const sortedBlueprints = [...SEARCHABLE_BLUEPRINTS].sort((a, b) => {
    if (Object.keys(scores).length > 0) {
      return (scores[`bp:${b.id}`] ?? -1) - (scores[`bp:${a.id}`] ?? -1);
    }
    return 0;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Saved Projects & Smart Match
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Search across your saved videos and viral story blueprints using semantic cosine similarity (`gemini-embedding-2`).
        </p>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <form onSubmit={handleSemanticSearch} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe a mood, twist, or genre (e.g. 'scary midnight elevator with friends')"
            className="w-full rounded-xl bg-[#08142a] border border-white/15 pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-sky-400/60"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="btn-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-semibold text-white glow-primary whitespace-nowrap disabled:opacity-50"
        >
          {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Smart Search
        </button>
      </form>

      {searchUsedModel && (
        <div className="text-xs text-zinc-400">
          Ranked by cosine similarity using <span className="font-mono text-sky-400">{searchUsedModel}</span>
        </div>
      )}

      {/* Saved Projects */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-white">
          Your Projects ({projects.length})
        </h2>
        {sortedProjects.length === 0 ? (
          <div className="studio-surface rounded-xl p-8 text-center text-sm text-zinc-400">
            No saved projects yet. Every generated story is automatically saved to the studio backend.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedProjects.map((p) => {
              const score = scores[`proj:${p.id}`];
              const active = p.id === activeProjectId;
              return (
                <div
                  key={p.id}
                  className={`studio-surface rounded-xl p-4 flex flex-col justify-between gap-3 ${
                    active ? 'border-sky-400/60' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-white leading-snug">
                        {p.title}
                      </h3>
                      {typeof score === 'number' && (
                        <span className="font-mono text-xs text-sky-400 tabular-nums shrink-0">
                          {(score * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">
                      {p.category.replace(/^Roblox\s+/i, '')} · {p.aspectRatio} · {p.language} · {p.scenes.length} scenes
                    </p>
                    <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                      {p.synopsis || p.prompt}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => onOpenProject(p)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Open in Editor
                    </button>
                    <button
                      type="button"
                      aria-label="Delete project"
                      onClick={() => onDeleteProject(p.id)}
                      className="p-1 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Semantic Story Blueprints */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-white">
          Viral Story Blueprints
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedBlueprints.map((bp) => {
            const score = scores[`bp:${bp.id}`];
            return (
              <div key={bp.id} className="studio-surface rounded-xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">{bp.title}</h3>
                    {typeof score === 'number' && (
                      <span className="font-mono text-xs text-cyan-300 tabular-nums shrink-0">
                        {(score * 100).toFixed(0)}%
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">{bp.category.replace(/^Roblox\s+/i, '')}</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">{bp.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUseTemplatePrompt(bp.description, bp.category)}
                  className="w-fit text-xs font-semibold text-cyan-300 hover:text-white"
                >
                  Use Blueprint
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
