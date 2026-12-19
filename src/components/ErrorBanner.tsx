import { AlertTriangle, X } from 'lucide-react';
import type { ApiErrorPayload } from '../types/studio';

interface ErrorBannerProps {
  error: ApiErrorPayload | string | null;
  onDismiss?: () => void;
}

export function ErrorBanner({ error, onDismiss }: ErrorBannerProps) {
  if (!error) return null;
  const payload: ApiErrorPayload = typeof error === 'string' ? { error } : error;

  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <p className="font-medium leading-snug">{payload.error}</p>
          {(payload.hint || payload.requiresPaidKey || payload.model) && (
            <p className="text-xs text-amber-200/80 leading-relaxed">
              {payload.model ? `Model: ${payload.model}. ` : ''}
              {payload.hint ||
                (payload.requiresPaidKey
                  ? 'Add a billing-enabled Gemini API key in Settings > Secrets to unlock this model.'
                  : '')}
            </p>
          )}
        </div>
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="text-amber-300/70 hover:text-amber-100 p-1 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
