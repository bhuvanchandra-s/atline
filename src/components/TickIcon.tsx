import { Check, CheckCheck, Clock, EyeOff } from 'lucide-react';
import type { TickState } from '../shared/types.ts';

interface TickIconProps {
  state: TickState;
  inverted?: boolean;
  className?: string;
}

export function TickIcon({ state, inverted = false, className = '' }: TickIconProps) {
  if (state === 'pending') {
    return (
      <Clock
        className={`h-3 w-3 shrink-0 ${inverted ? 'text-white/75' : 'text-[#9CA3AF]'} ${className}`}
        aria-label="Sending"
      />
    );
  }
  if (state === 'hidden') {
    return (
      <EyeOff
        className={`h-3 w-3 shrink-0 ${inverted ? 'text-white/75' : 'text-[#9CA3AF]'} ${className}`}
        aria-label="Read receipts hidden by privacy setting"
      />
    );
  }
  if (state === 'read') {
    return (
      <CheckCheck
        className={`h-3.5 w-3.5 shrink-0 ${inverted ? 'text-white' : 'text-[#3B82F6]'} ${className}`}
        aria-label="Read"
      />
    );
  }
  if (state === 'delivered') {
    return (
      <CheckCheck
        className={`h-3.5 w-3.5 shrink-0 ${inverted ? 'text-white/75' : 'text-[#9CA3AF]'} ${className}`}
        aria-label="Delivered"
      />
    );
  }
  return (
    <Check
      className={`h-3.5 w-3.5 shrink-0 ${inverted ? 'text-white/75' : 'text-[#9CA3AF]'} ${className}`}
      aria-label="Sent"
    />
  );
}
