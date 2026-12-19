import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Loader2, Search } from 'lucide-react';
import { studioApi, StudioApiError } from '../lib/api';
import type { ApiErrorPayload, ResearchFinding } from '../types/studio';
import { ErrorBanner } from './ErrorBanner';

export function ResearchLabView() {
  const [prompt, setPrompt] = useState(
    'What Roblox horror story formats, hooks, and pacing trends are getting the highest retention on YouTube Shorts right now?'
  );
  const [mode, setMode] = useState<'deep_research' | 'quick_search'>('quick_search');
  const [finding, setFinding] = useState<ResearchFinding | null>(null);
  const [error, setError] = useState<ApiErrorPayload | string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isRunning) return;
    setError(null);
    setIsRunning(true);
    if (pollRef.current) window.clearInterval(pollRef.current);

    const newFinding: ResearchFinding = {
      id: `res_${Date.now()}`,
      prompt: prompt.trim(),
      mode,
      status: 'running',
      progressText:
        mode === 'deep_research'
          ? 'Launching Gemini Deep Research agent...'
          : 'Searching live web sources...',
      reportText: '',
      thoughts: [],
      citations: [],
      createdAt: new Date().toISOString(),
    };
    setFinding(newFinding);

    try {
      const started = await studioApi.startResearch({ prompt: prompt.trim(), mode });

      if (mode === 'quick_search' || started.status === 'completed') {
        setFinding({
          ...newFinding,
          status: 'completed',
          reportText: started.reportText || 'No summary returned.',
          thoughts: started.thoughts || [],
          citations: started.citations || [],
        });
        setIsRunning(false);
        return;
      }

      const interactionId = started.interactionId;
      if (!interactionId) {
        throw new Error('Deep Research did not return an interaction ID.');
      }

      setFinding((prev) =>
        prev
          ? {
              ...prev,
              interactionId,
              progressText: 'Agent is planning and browsing sources in the background...',
            }
          : prev
      );

      pollRef.current = window.setInterval(async () => {
        try {
          const status = await studioApi.getResearchStatus(interactionId);
          if (status.status === 'completed') {
            if (pollRef.current) window.clearInterval(pollRef.current);
            setFinding((prev) =>
              prev
                ? {
                    ...prev,
                    status: 'completed',
                    reportText: status.reportText || 'Completed with no text output.',
                    thoughts: status.thoughts || [],
                    citations: status.citations || [],
                  }
                : prev
            );
            setIsRunning(false);
          } else if (status.status === 'failed') {
            if (pollRef.current) window.clearInterval(pollRef.current);
            setError(status.error || 'Deep Research failed.');
            setFinding((prev) =>
              prev ? { ...prev, status: 'failed', error: status.error } : prev
            );
            setIsRunning(false);
          } else {
            setFinding((prev) =>
              prev
                ? {
                    ...prev,
                    thoughts: status.thoughts || prev.thoughts,
                    progressText: `Research status: ${status.status}...`,
                  }
                : prev
            );
          }
        } catch (pollErr) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          if (pollErr instanceof StudioApiError) setError(pollErr.payload);
          else setError('Polling Deep Research failed.');
          setIsRunning(false);
        }
      }, 6000);
    } catch (err) {
      if (err instanceof StudioApiError) setError(err.payload);
      else setError(err instanceof Error ? err.message : 'Research request failed.');
      setFinding((prev) => (prev ? { ...prev, status: 'failed' } : prev));
      setIsRunning(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Viral Trend Research
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Run quick grounded web searches with Gemini Helium or launch the autonomous Deep Research agent (`deep-research-preview-04-2026`, requires a paid API key).
        </p>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <form onSubmit={handleStart} className="studio-surface rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-lg bg-[#030712] border border-white/10 w-fit">
          <button
            type="button"
            onClick={() => setMode('quick_search')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'quick_search' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Quick Search (Google Grounding)
          </button>
          <button
            type="button"
            onClick={() => setMode('deep_research')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'deep_research' ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Deep Research Agent (Paid)
          </button>
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask about viral Roblox horror formats, Brookhaven tropes, retention hooks..."
          className="w-full rounded-xl bg-[#030712] border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-400/60"
        />

        <button
          type="submit"
          disabled={isRunning || !prompt.trim()}
          className="btn-shimmer inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-semibold text-white glow-primary disabled:opacity-50"
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          {mode === 'deep_research' ? 'Start Deep Research' : 'Search Viral Trends'}
        </button>
      </form>

      {finding && (
        <div className="studio-surface rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Globe className="w-4 h-4 text-sky-400" />
              {finding.mode === 'deep_research' ? 'Deep Research Report' : 'Grounded Trend Findings'}
            </div>
            <span className="text-xs text-zinc-400">
              {finding.status === 'running' ? finding.progressText : finding.status}
            </span>
          </div>

          {finding.thoughts.length > 0 && (
            <div className="rounded-lg bg-[#040b18] border border-white/10 p-3 space-y-1">
              <div className="text-[11px] font-medium text-cyan-300">Research Reasoning</div>
              {finding.thoughts.slice(-3).map((t, i) => (
                <p key={i} className="text-xs text-zinc-400 leading-relaxed">
                  {t}
                </p>
              ))}
            </div>
          )}

          {finding.reportText && (
            <div className="text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed">
              {finding.reportText}
            </div>
          )}

          {finding.citations.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-xs font-semibold text-zinc-300">Cited Sources</div>
              <div className="flex flex-col gap-1.5">
                {finding.citations.map((c) => (
                  <a
                    key={c.url}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{c.title || c.url}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
