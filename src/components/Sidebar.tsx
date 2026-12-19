import {
  Clapperboard,
  Film,
  FolderKanban,
  Globe,
  MessageSquare,
  Mic,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { APP_LOGO } from '../lib/constants';
import type { StudioView } from '../types/studio';

interface SidebarProps {
  activeView: StudioView;
  onSelectView: (view: StudioView) => void;
  hasActiveProject: boolean;
  projectCount: number;
}

const CORE_ITEMS: Array<{
  id: StudioView;
  label: string;
  short: string;
  icon: typeof Clapperboard;
}> = [
  { id: 'generator', label: 'Create Video', short: 'Create', icon: Clapperboard },
  { id: 'real_reels', label: '3D Reels & AI', short: '3D Reels', icon: Sparkles },
  { id: 'editor', label: 'CapCut Editor', short: 'Edit', icon: Film },
  { id: 'chat', label: 'AI Chatbot', short: 'Chat', icon: MessageSquare },
  { id: 'characters', label: 'Files & Cast', short: 'Files', icon: Users },
];

const MORE_ITEMS: Array<{
  id: StudioView;
  label: string;
  icon: typeof Clapperboard;
}> = [
  { id: 'voice', label: 'Voice Assistant', icon: Mic },
  { id: 'social', label: 'Social Package', icon: Share2 },
  { id: 'research', label: 'Trend Research', icon: Globe },
  { id: 'library', label: 'Saved Library', icon: FolderKanban },
];

export function Sidebar({ activeView, onSelectView, hasActiveProject, projectCount }: SidebarProps) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-white/10 bg-[#050c1b]/95 select-none">
        <div className="px-4 py-4 border-b border-white/10 flex items-center gap-3">
          <img
            src={APP_LOGO}
            alt="HUNTER AI VIDEO MAKER logo"
            className="w-9 h-9 rounded-xl border border-sky-500/40 object-cover shrink-0 shadow-[0_0_20px_-6px_rgba(14,165,233,0.75)]"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-extrabold tracking-tight text-white leading-tight truncate">
              HUNTER <span className="text-sky-400">AI</span>
            </div>
            <p className="text-[10px] font-medium text-cyan-300 leading-tight truncate">
              VIDEO MAKER
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
          <div className="space-y-1">
            {CORE_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectView(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-blue-600/20 text-white border border-sky-500/40 shadow-[0_0_20px_-8px_rgba(14,165,233,0.65)]'
                      : 'text-zinc-400 border border-transparent hover:text-zinc-100 hover:bg-white/5'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-400' : 'text-zinc-500'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              More Tools
            </div>
            {MORE_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectView(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-blue-600/20 text-white border border-sky-500/40'
                      : 'text-zinc-400 border border-transparent hover:text-zinc-100 hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-sky-400' : 'text-zinc-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'library' && projectCount > 0 && (
                    <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                      {projectCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="px-4 py-3 border-t border-white/10 text-[11px] text-zinc-500 flex items-center justify-between">
          <span>{hasActiveProject ? 'Project ready' : 'Free Studio'}</span>
          <span className="font-mono text-emerald-400">PWA</span>
        </div>
      </aside>

      {/* Clean 5-Tab Android-Style Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#050c1b]/95 backdrop-blur-md">
        <div className="grid grid-cols-5 px-1 py-1.5">
          {CORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-lg transition-colors ${
                  active ? 'bg-blue-600/25 text-sky-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="mt-0.5 text-[10px] font-medium whitespace-nowrap">
                  {item.short}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
