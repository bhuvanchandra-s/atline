import {
  BarChart3,
  Bell,
  Bookmark,
  EyeOff,
  Menu,
  MessageSquare,
  Phone,
  PhoneIncoming,
  Video,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { Avatar } from './Avatar.tsx';
import { formatDuration, formatListTime } from '../lib/theme.ts';

export function SecondaryViews() {
  const railTab = useChatStore((s) => s.railTab);
  const calls = useChatStore((s) => s.calls);
  const bookmarks = useChatStore((s) => s.bookmarks);
  const notifications = useChatStore((s) => s.notifications);
  const selectConversation = useChatStore((s) => s.selectConversation);
  const startCall = useChatStore((s) => s.startCall);
  const toggleBookmark = useChatStore((s) => s.toggleBookmark);
  const setMobileNavOpen = useChatStore((s) => s.setMobileNavOpen);
  const chatDrawerOpen = useChatStore((s) => s.chatDrawerOpen);
  const setChatDrawerOpen = useChatStore((s) => s.setChatDrawerOpen);

  const mobileMenuBtn = (
    <button
      onClick={() => setMobileNavOpen(true)}
      aria-label="Open navigation"
      className="md:hidden h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#111111] flex items-center justify-center cursor-pointer shrink-0"
    >
      <Menu className="h-4 w-4" />
    </button>
  );

  const reopenChatBtn = !chatDrawerOpen ? (
    <button
      onClick={() => setChatDrawerOpen(true)}
      className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
    >
      <MessageSquare className="h-3.5 w-3.5" />
      Chat
    </button>
  ) : null;

  if (railTab === 'calls') {
    return (
      <main className="flex-1 min-w-0 bg-white overflow-y-auto thin-scroll">
        <div className="h-[58px] px-4 sm:px-6 border-b border-[#EDEDED] flex items-center justify-between gap-3 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {mobileMenuBtn}
            <h1 className="font-display font-semibold text-[15px] text-[#111111] tracking-tight truncate">
              Calls
            </h1>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[12px] text-[#6B7280] tabular-nums">
              {calls.length} recent
            </span>
            {reopenChatBtn}
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-6 py-7">
          <p className="text-[13px] text-[#6B7280] mb-5">
            Recent voice and video calls across your @handle chats.
          </p>

          <div className="divide-y divide-[#EDEDED] border-t border-b border-[#EDEDED]">
            {calls.length === 0 ? (
              <div className="py-16 text-center text-[13px] text-[#9CA3AF]">
                No call history yet.
              </div>
            ) : (
              calls.map((c) => (
                <div
                  key={c.id}
                  className="py-3.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-4 hover:bg-[#F8F8F8] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={c.conversationName}
                      color={c.conversationAvatarColor}
                      size="md"
                      isGroup
                    />
                    <div className="min-w-0">
                      <div className="font-display font-semibold text-[13.5px] text-[#111111] truncate">
                        {c.conversationName}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#6B7280] mt-0.5">
                        <PhoneIncoming
                          className={`h-3 w-3 ${
                            c.status === 'missed' ? 'text-[#F95738]' : 'text-emerald-600'
                          }`}
                        />
                        <span className="capitalize">{c.status}</span>
                        <span>·</span>
                        <span>{c.initiatorName}</span>
                        {c.durationSec > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {formatDuration(c.durationSec)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11.5px] font-mono text-[#9CA3AF] tabular-nums mr-2">
                      {formatListTime(c.createdAt)}
                    </span>
                    <button
                      onClick={() => void startCall(c.conversationId, 'voice')}
                      className="h-8.5 w-8.5 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Start voice call"
                    >
                      <Phone className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void startCall(c.conversationId, 'video')}
                      className="h-8.5 w-8.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Start video call"
                    >
                      <Video className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    );
  }

  if (railTab === 'bookmarks') {
    return (
      <main className="flex-1 min-w-0 bg-white overflow-y-auto thin-scroll">
        <div className="h-[58px] px-4 sm:px-6 border-b border-[#EDEDED] flex items-center justify-between gap-3 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {mobileMenuBtn}
            <h1 className="font-display font-semibold text-[15px] text-[#111111] tracking-tight truncate">
              Favorites
            </h1>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[12px] text-[#6B7280] tabular-nums">
              {bookmarks.length} saved
            </span>
            {reopenChatBtn}
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-6 py-7">
          <p className="text-[13px] text-[#6B7280] mb-5">
            Important messages and notes bookmarked across conversations.
          </p>

          <div className="space-y-2.5">
            {bookmarks.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-[#EDEDED]">
                <Bookmark className="h-7 w-7 text-[#D1D5DB] mx-auto mb-2.5" />
                <p className="text-[13px] text-[#9CA3AF]">
                  Nothing saved yet. Hover any message and tap the bookmark icon.
                </p>
              </div>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.messageId}
                  className="p-4 rounded-2xl border border-[#EDEDED] bg-[#F8F8F8] hover:bg-[#F3F4F6] flex items-start justify-between gap-4 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar
                      name={bm.senderName}
                      color={bm.senderAvatarColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] flex-wrap">
                        <span className="font-semibold text-[#111111]">
                          {bm.senderName}
                        </span>
                        <span className="text-[#9CA3AF]">in</span>
                        <button
                          onClick={() => void selectConversation(bm.conversationId)}
                          className="font-medium text-[#111111] underline decoration-[#D1D5DB] underline-offset-2 hover:decoration-[#111111] cursor-pointer"
                        >
                          {bm.conversationName}
                        </button>
                        <span className="text-[#9CA3AF] font-mono text-[11px] tabular-nums">
                          · {formatListTime(bm.createdAt)}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#111111] mt-1 leading-relaxed break-words">
                        {bm.content}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => void toggleBookmark(bm.messageId)}
                    className="p-1.5 text-[#111111] hover:bg-white rounded-full cursor-pointer shrink-0 transition-colors"
                    title="Remove saved message"
                    aria-label="Remove bookmark"
                  >
                    <Bookmark className="h-4 w-4 fill-current" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 min-w-0 bg-white overflow-y-auto thin-scroll">
      <div className="h-[58px] px-4 sm:px-6 border-b border-[#EDEDED] flex items-center justify-between gap-3 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          {mobileMenuBtn}
          <h1 className="font-display font-semibold text-[15px] text-[#111111] tracking-tight truncate">
            Alerts
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-[12px] text-[#6B7280] tabular-nums">
            {notifications.length} updates
          </span>
          {reopenChatBtn}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-7">
        <p className="text-[13px] text-[#6B7280] mb-5">
          Live poll activity, unread messages, and account privacy updates.
        </p>

        <div className="divide-y divide-[#EDEDED] border-t border-b border-[#EDEDED]">
          {notifications.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-[#9CA3AF]">
              You&apos;re all caught up.
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => void selectConversation(n.conversationId)}
                className="w-full py-3.5 px-2 -mx-2 rounded-xl flex items-start gap-3 text-left hover:bg-[#F8F8F8] transition-colors cursor-pointer"
              >
                <div className="h-9 w-9 rounded-full bg-[#F3F4F6] flex items-center justify-center shrink-0 mt-0.5">
                  {n.kind === 'poll' ? (
                    <BarChart3 className="h-4 w-4 text-[#111111]" />
                  ) : n.kind === 'receipt_privacy' ? (
                    <EyeOff className="h-4 w-4 text-[#6B7280]" />
                  ) : n.kind === 'message' ? (
                    <MessageSquare className="h-4 w-4 text-[#3B82F6]" />
                  ) : (
                    <Bell className="h-4 w-4 text-[#F95738]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-[13.5px] text-[#111111] truncate">
                      {n.conversationName}
                    </span>
                    <span className="text-[11px] font-mono text-[#9CA3AF] tabular-nums shrink-0">
                      {formatListTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#6B7280] mt-0.5 leading-relaxed">
                    <span className="font-medium text-[#111111]">{n.actorName}:</span>{' '}
                    {n.summary}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
