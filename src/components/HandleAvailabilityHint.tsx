import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { toHandle } from '../lib/handles.ts';

interface HandleAvailabilityHintProps {
  value: string;
  currentHandle?: string;
  onSelectSuggestion: (handle: string) => void;
}

/**
 * Live Instagram-style @handle availability indicator with one-click suggestions
 * verified directly against PostgreSQL.
 */
export function HandleAvailabilityHint({
  value,
  currentHandle,
  onSelectSuggestion,
}: HandleAvailabilityHintProps) {
  const checkHandleAvailability = useChatStore((s) => s.checkHandleAvailability);
  const clean = toHandle(value);
  const currentClean = currentHandle ? toHandle(currentHandle) : '';

  const [status, setStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'unchanged'>('idle');
  const [reason, setReason] = useState<string>('');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    if (!value.trim()) {
      setStatus('idle');
      setSuggestions([]);
      setReason('');
      return;
    }
    if (currentClean && clean === currentClean) {
      setStatus('unchanged');
      setSuggestions([]);
      setReason('');
      return;
    }
    if (clean.length < 3) {
      setStatus('taken');
      setReason('At least 3 letters, numbers, dots, or underscores.');
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkHandleAvailability(clean);
        if (cancelled) return;
        if (res.available) {
          setStatus('available');
          setReason('');
          setSuggestions([]);
        } else {
          setStatus('taken');
          setReason(res.reason || `@${clean} is already taken.`);
          setSuggestions(res.suggestions);
        }
      } catch {
        if (!cancelled) setStatus('idle');
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, clean, currentClean, checkHandleAvailability]);

  if (status === 'idle' || status === 'unchanged') return null;

  return (
    <div className="mt-1.5 space-y-1.5">
      {status === 'checking' && (
        <div className="inline-flex items-center gap-1.5 text-[11px] text-[#6B7280]">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Checking @{clean}…</span>
        </div>
      )}

      {status === 'available' && (
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <Check className="h-3.5 w-3.5" />
          <span>@{clean} is available</span>
        </div>
      )}

      {status === 'taken' && (
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
            <X className="h-3.5 w-3.5" />
            <span>{reason}</span>
          </div>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] text-[#9CA3AF]">Try:</span>
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => onSelectSuggestion(sug)}
                  className="px-2 py-0.5 rounded-full bg-[#F3F4F6] hover:bg-[#111111] hover:text-white text-[11px] font-mono text-[#111111] transition-colors cursor-pointer"
                >
                  @{sug}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
