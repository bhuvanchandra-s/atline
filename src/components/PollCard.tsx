import { BarChart3, Check } from 'lucide-react';
import type { PollDTO } from '../shared/types.ts';

interface PollCardProps {
  poll: PollDTO;
  onVote: (pollId: string, optionId: string) => void;
}

export function PollCard({ poll, onVote }: PollCardProps) {
  return (
    <div className="w-full max-w-[340px] rounded-2xl border border-[#EAEAEA] bg-white p-3.5 text-[#111111]">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] mb-1">
        <BarChart3 className="h-3.5 w-3.5" />
        <span>Poll · {poll.allowMultiple ? 'Multiple' : 'Single choice'}</span>
      </div>
      <h4 className="font-display font-semibold text-[13.5px] text-[#111111] leading-snug mb-2.5">
        {poll.question}
      </h4>

      <div className="space-y-1.5">
        {poll.options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => onVote(poll.id, opt.id)}
            aria-pressed={opt.votedByMe}
            className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
              opt.votedByMe
                ? 'border-[#111111] bg-[#FAFAFA]'
                : 'border-[#EAEAEA] bg-[#F7F7F7] hover:border-[#D4D4D4]'
            }`}
          >
            <span
              className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                opt.votedByMe ? 'bg-[#111111]/10' : 'bg-[#E5E7EB]/80'
              }`}
              style={{ width: `${opt.percentage}%` }}
              aria-hidden="true"
            />
            <span className="relative flex items-center gap-2 text-[12.5px] font-medium text-[#111111] truncate">
              <span
                className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                  opt.votedByMe
                    ? 'border-[#111111] bg-[#111111] text-white'
                    : 'border-[#C7C7CC] bg-white'
                }`}
              >
                {opt.votedByMe && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
              <span className="truncate">{opt.text}</span>
            </span>
            <span className="relative font-mono tabular-nums text-[11.5px] font-semibold text-[#374151] shrink-0">
              {opt.percentage}%
            </span>
          </button>
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-[#9CA3AF]">
        <span>Tap an option to vote</span>
        <span className="font-mono tabular-nums">
          {poll.totalVoters} {poll.totalVoters === 1 ? 'vote' : 'votes'}
        </span>
      </div>
    </div>
  );
}
