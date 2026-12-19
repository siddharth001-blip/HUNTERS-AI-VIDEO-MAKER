import { Clock, Download, Plus } from 'lucide-react';
import { APP_LOGO } from '../lib/constants';
import type { StudioView } from '../types/studio';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeView: StudioView;
  projectTitle?: string;
  onNewProject: () => void;
  onGoExport: () => void;
  canExport: boolean;
  onOpenActivity: () => void;
  isAiWorking: boolean;
  activityCount: number;
}

const VIEW_LABELS: Record<StudioView, string> = {
  generator: 'Create Video',
  real_reels: '3D Reels & AI',
  editor: 'CapCut Editor',
  characters: 'Files & Cast',
  social: 'Social Package',
  research: 'Trend Research',
  voice: 'Voice Assistant',
  chat: 'AI Chatbot',
  library: 'Saved Library',
};

export function TopBar({
  activeView,
  projectTitle,
  onNewProject,
  onGoExport,
  canExport,
  onOpenActivity,
  isAiWorking,
  activityCount,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-sky-400/15 bg-[#050c1b]/90 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-3">
      {/* Zone 1: Brand / Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={APP_LOGO}
          alt="Hunter AI logo"
          className="lg:hidden w-7 h-7 rounded-lg border border-cyan-400/40 object-cover shrink-0 shadow-[0_0_16px_-4px_rgba(34,211,238,0.65)]"
        />
        <span className="lg:hidden font-display text-sm font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
          HUNTER <span className="text-cyan-400">AI</span>
        </span>
        <span className="hidden lg:inline text-sm text-sky-200/60 whitespace-nowrap shrink-0">
          Studio
        </span>
        <span className="hidden lg:inline text-sky-800" aria-hidden="true">/</span>
        <span className="hidden sm:inline text-sm font-semibold text-white whitespace-nowrap truncate">
          {VIEW_LABELS[activeView]}
        </span>
        {projectTitle && (
          <>
            <span className="hidden md:inline text-sky-800" aria-hidden="true">·</span>
            <span className="hidden md:inline text-xs text-sky-200/60 truncate max-w-[200px]">
              {projectTitle}
            </span>
          </>
        )}
      </div>

      {/* Zone 2: Minimal right actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenActivity}
          aria-label="Open AI work log"
          className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-sky-100 border border-sky-400/25 bg-sky-500/10 rounded-lg hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0"
        >
          <Clock className={`w-3.5 h-3.5 text-cyan-300 ${isAiWorking ? 'animate-pulse' : ''}`} />
          <span className="hidden sm:inline">Activity</span>
          {activityCount > 0 && (
            <span className="font-mono text-[10px] text-cyan-300 tabular-nums">
              {activityCount}
            </span>
          )}
          {isAiWorking && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
          )}
        </button>

        <PWAInstallButton />

        <button
          onClick={onNewProject}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-100 border border-sky-400/20 rounded-lg hover:bg-sky-500/10 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
        {canExport && (
          <button
            onClick={onGoExport}
            className="btn-shimmer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-cyan-500 rounded-lg glow-primary transition-all whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        )}
      </div>
    </header>
  );
}
