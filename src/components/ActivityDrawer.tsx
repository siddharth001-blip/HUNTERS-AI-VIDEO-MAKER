import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type { AIWorkRun } from '../types/studio';
import { PipelineTracker } from './PipelineTracker';

interface ActivityDrawerProps {
  runs: AIWorkRun[];
  isOpen: boolean;
  onToggleOpen: () => void;
  onClearHistory: () => void;
}

function fmtElapsed(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 1000) return `${safe}ms`;
  const sec = safe / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${s}s`;
}

function fmtClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ActivityDrawer({
  runs,
  isOpen,
  onToggleOpen,
  onClearHistory,
}: ActivityDrawerProps) {
  const [now, setNow] = useState(() => Date.now());
  const latestRun = runs[0];
  const isRunning = latestRun?.status === 'running';

  useEffect(() => {
    if (!isRunning) return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [isRunning]);

  if (runs.length === 0 && !isOpen) return null;

  const runningStep = latestRun?.steps.find((s) => s.status === 'running');
  const latestElapsed = latestRun
    ? (latestRun.endedAt || now) - latestRun.startedAt
    : 0;

  return (
    <>
      {/* Compact Floating Live Activity Bar (above mobile bottom nav) */}
      {latestRun && !isOpen && (
        <button
          type="button"
          onClick={onToggleOpen}
          className="fixed bottom-[68px] lg:bottom-4 right-3 left-3 sm:left-auto sm:w-80 z-30 flex items-center justify-between gap-2.5 rounded-xl border border-cyan-400/40 bg-[#061024]/95 backdrop-blur-md px-3.5 py-2.5 text-left shadow-[0_0_28px_-10px_rgba(14,165,233,0.85)] hover:border-cyan-300/70 transition-all"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isRunning ? (
              <Loader2 className="w-4 h-4 text-cyan-300 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {runningStep ? runningStep.label : latestRun.title}
              </div>
              <div className="text-[10px] text-sky-300/80 font-mono tabular-nums">
                {isRunning
                  ? `Working · ${fmtElapsed(latestElapsed)}`
                  : `Done in ${fmtElapsed(latestElapsed)} · ${latestRun.steps.length} steps`}
              </div>
            </div>
          </div>
          <ChevronUp className="w-4 h-4 text-sky-300 shrink-0" />
        </button>
      )}

      {/* Expandable Slide-Up AI Work Log Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/65 backdrop-blur-sm p-0 lg:p-4">
          <div className="w-full lg:max-w-2xl max-h-[82vh] flex flex-col rounded-t-2xl lg:rounded-2xl border border-sky-400/35 bg-[#050e20] shadow-[0_0_50px_-14px_rgba(14,165,233,0.65)] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-sky-400/15 bg-[#07142b]">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-300" />
                <h2 className="font-display text-sm sm:text-base font-bold text-white">
                  AI Work Log & Timer
                </h2>
                <span className="font-mono text-[11px] text-sky-300/80">
                  ({runs.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {runs.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-400/20 text-[11px] text-sky-200 hover:bg-sky-500/10"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close AI work log"
                  onClick={onToggleOpen}
                  className="p-1.5 rounded-lg border border-sky-400/20 text-sky-200 hover:bg-sky-500/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {runs.length === 0 ? (
                <div className="py-10 text-center text-xs text-sky-200/65">
                  Abhi tak koi task run nahi hua. Create Video ya 3D Reels chalao — har step aur time yahan live dikhega!
                </div>
              ) : (
                runs.map((run, idx) => (
                  <RunCard key={run.id} run={run} defaultExpanded={idx === 0} />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function RunCard({ run, defaultExpanded }: { run: AIWorkRun; defaultExpanded: boolean }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const totalMs = run.endedAt ? run.endedAt - run.startedAt : Date.now() - run.startedAt;

  return (
    <div className="rounded-xl border border-sky-400/20 bg-[#08152d] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-sky-500/5 transition-colors"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white truncate">
            {run.status === 'running' ? (
              <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="truncate">{run.title}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-sky-200/65 font-mono tabular-nums">
            {fmtClock(run.startedAt)} · {run.status === 'running' ? 'Working...' : `Took ${fmtElapsed(totalMs)}`} ·{' '}
            {run.steps.filter((s) => s.status === 'done').length}/{run.steps.length} done
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-sky-300 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-sky-300 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="p-3 pt-0 border-t border-sky-400/10">
          <PipelineTracker
            steps={run.steps}
            title={run.title}
            startedAt={run.startedAt}
            endedAt={run.endedAt}
            compact
          />
        </div>
      )}
    </div>
  );
}
