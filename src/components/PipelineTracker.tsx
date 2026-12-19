import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Clock, Loader2, ShieldAlert } from 'lucide-react';
import type { PipelineStepState } from '../types/studio';

interface PipelineTrackerProps {
  steps: PipelineStepState[];
  title?: string;
  startedAt?: number;
  endedAt?: number;
  compact?: boolean;
}

function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 1000) return `${safe}ms`;
  const totalSec = safe / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PipelineTracker({
  steps,
  title = 'AI Live Work',
  startedAt,
  endedAt,
  compact = false,
}: PipelineTrackerProps) {
  const [now, setNow] = useState(() => Date.now());
  const isRunning = steps.some((s) => s.status === 'running') && !endedAt;

  useEffect(() => {
    if (!isRunning || !startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(timer);
  }, [isRunning, startedAt]);

  const completedCount = steps.filter(
    (s) => s.status === 'done' || s.status === 'limited'
  ).length;
  const pct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;
  const elapsedMs = startedAt ? (endedAt || now) - startedAt : 0;
  const activeStep = steps.find((s) => s.status === 'running');

  return (
    <div className="studio-surface neon-border-blue rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
            {title}
          </h3>
          <p className="text-[11px] text-sky-200/75 truncate">
            {activeStep
              ? `Working on: ${activeStep.label}...`
              : `${steps.filter((s) => s.status === 'done').length} of ${steps.length} steps complete`}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-xs font-mono text-cyan-200 tabular-nums shrink-0">
          <Clock className="w-3.5 h-3.5 text-cyan-300" />
          {startedAt ? formatDuration(elapsedMs) : `${pct}%`}
        </div>
      </div>

      {/* Smooth Cinematic Blue Neon Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-sky-950/90 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 bg-gradient-to-r from-blue-600 via-sky-400 to-cyan-300 ${
            isRunning ? 'animate-pulse' : ''
          }`}
          style={{ width: `${Math.max(isRunning ? 8 : 0, pct)}%` }}
        />
      </div>

      <div
        className={`grid gap-2 ${
          compact
            ? 'grid-cols-1'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {steps.map((s) => {
          const running = s.status === 'running';
          const done = s.status === 'done';
          const limited = s.status === 'limited';
          const error = s.status === 'error';

          return (
            <div
              key={s.step}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
                running
                  ? 'border-cyan-400/60 bg-sky-500/15 shadow-[0_0_18px_-8px_rgba(34,211,238,0.8)]'
                  : done
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : limited
                  ? 'border-amber-500/30 bg-amber-500/5'
                  : error
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : 'border-sky-400/10 bg-sky-500/[0.03]'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {running && <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin" />}
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                {limited && <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />}
                {error && <AlertCircle className="w-3.5 h-3.5 text-rose-400" />}
                {s.status === 'pending' && <Circle className="w-3.5 h-3.5 text-sky-900" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-sky-50">
                  <span className="truncate">
                    <span className="font-mono text-[10px] text-sky-400/70 mr-1.5 tabular-nums">
                      {String(s.step).padStart(2, '0')}
                    </span>
                    {s.label}
                  </span>
                  {typeof s.durationMs === 'number' && s.durationMs >= 0 && (done || limited) && (
                    <span className="font-mono text-[10px] text-sky-300/70 tabular-nums shrink-0">
                      {formatDuration(s.durationMs)}
                    </span>
                  )}
                </div>
                {s.detail && (
                  <p className="mt-0.5 text-[11px] text-sky-200/65 leading-snug line-clamp-2">
                    {s.detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
