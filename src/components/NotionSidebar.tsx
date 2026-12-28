import { useMemo } from 'react';
import {
  Archive,
  Bookmark,
  Building2,
  Compass,
  Home,
  Inbox,
  LogOut,
  MessageSquare,
  Phone,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { Avatar } from './Avatar.tsx';
import { AtlineLogo } from './AtlineLogo.tsx';

export function NotionSidebar() {
  const me = useChatStore((s) => s.me);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const selectConversation = useChatStore((s) => s.selectConversation);
  const railTab = useChatStore((s) => s.railTab);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const showArchived = useChatStore((s) => s.showArchived);
  const setShowArchived = useChatStore((s) => s.setShowArchived);
  const setNewChatOpen = useChatStore((s) => s.setNewChatOpen);
  const setSettingsOpen = useChatStore((s) => s.setSettingsOpen);
  const setAuthModalOpen = useChatStore((s) => s.setAuthModalOpen);
  const setChatDrawerOpen = useChatStore((s) => s.setChatDrawerOpen);
  const messageRequests = useChatStore((s) => s.messageRequests);
  const mobileNavOpen = useChatStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useChatStore((s) => s.setMobileNavOpen);
  const authMode = useChatStore((s) => s.authMode);
  const userStartedConvIds = useChatStore((s) => s.userStartedConvIds);
  const signOut = useChatStore((s) => s.signOut);

  const visibleConvs = useMemo(() => {
    return conversations
      .filter((c) => {
        if (authMode === 'new-user' && !userStartedConvIds.includes(c.id)) return false;
        return showArchived ? c.archived : !c.archived;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const ta = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const tb = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
        return tb - ta;
      });
  }, [conversations, showArchived, authMode, userStartedConvIds]);

  const navBtn = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
      active
        ? 'bg-[#ECECEC] text-[#111111] font-medium'
        : 'text-[#6B7280] hover:bg-[#EFEFEF] hover:text-[#111111]'
    }`;

  return (
    <aside
      className={`${
        mobileNavOpen
          ? 'fixed inset-y-0 left-0 z-40 flex shadow-2xl md:static md:shadow-none'
          : 'hidden md:flex'
      } w-[244px] shrink-0 bg-[#F8F8F8] border-r border-[#EDEDED] flex-col h-full select-none`}
      aria-label="Primary navigation"
    >
      {/* Top Brand Header (CHATTRI inspired) */}
      <div className="h-[58px] shrink-0 px-4 flex items-center justify-between">
        <button
          onClick={() => {
            setShowArchived(false);
            setRailTab('home');
          }}
          className="flex items-center gap-2 cursor-pointer"
        >
          <AtlineLogo className="h-6.5 w-6.5" />
          <span className="font-display font-extrabold text-[15px] tracking-tight text-[#111111]">
            ATLINE
          </span>
        </button>

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setNewChatOpen(true)}
            title="New message"
            aria-label="New conversation"
            className="h-7 w-7 rounded-lg hover:bg-[#EAEAEA] text-[#6B7280] hover:text-[#111111] flex items-center justify-center cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="md:hidden h-7 w-7 rounded-lg hover:bg-[#EAEAEA] text-[#6B7280] hover:text-[#111111] flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto thin-scroll px-3 pb-3 space-y-5">
        {/* GENERAL */}
        <section>
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            General
          </div>
          <div className="space-y-0.5">
            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('home');
              }}
              className={navBtn(railTab === 'home')}
            >
              <Home className="h-4 w-4 shrink-0" />
              <span>Dashboard</span>
            </button>

            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('chats');
                setChatDrawerOpen(true);
              }}
              className={navBtn(railTab === 'chats' && !showArchived)}
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>Messenger</span>
            </button>

            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('discover');
              }}
              className={navBtn(railTab === 'discover')}
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>Discover @</span>
            </button>

            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('bookmarks');
              }}
              className={navBtn(railTab === 'bookmarks')}
            >
              <Bookmark className="h-4 w-4 shrink-0" />
              <span>Favorites</span>
            </button>
          </div>
        </section>

        {/* DIRECTORY */}
        <section>
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Directory
          </div>
          <div className="space-y-0.5">
            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('businesses');
              }}
              className={navBtn(railTab === 'businesses')}
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span className="flex-1 text-left">Businesses</span>
            </button>

            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('requests');
              }}
              className={navBtn(railTab === 'requests')}
            >
              <Inbox className="h-4 w-4 shrink-0" />
              <span className="flex-1 text-left">Requests</span>
              {messageRequests.length > 0 && (
                <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#F95738] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {messageRequests.length}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                setShowArchived(false);
                setRailTab('calls');
              }}
              className={navBtn(railTab === 'calls')}
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span>Calls</span>
            </button>
          </div>
        </section>

        {/* MESSAGES (CHATTRI exact style with coral unread dots) */}
        <section>
          <div className="px-2.5 pb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              {showArchived ? 'Archived' : 'Messages'}
            </span>
            <button
              onClick={() => setShowArchived(!showArchived)}
              className="text-[10.5px] text-[#9CA3AF] hover:text-[#111111] cursor-pointer"
              title={showArchived ? 'Show active' : 'Show archived'}
            >
              <Archive className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-0.5">
            {visibleConvs.length === 0 ? (
              <div className="px-2.5 py-2 text-[11.5px] text-[#9CA3AF]">
                {showArchived ? 'No archived chats' : 'No messages yet'}
              </div>
            ) : (
              visibleConvs.map((c) => {
              const active = c.id === activeConversationId;
              const peerOnline =
                c.type === 'direct'
                  ? c.participants.some((p) => p.userId !== me?.id && p.status === 'online')
                  : c.onlineCount > 0;

              return (
                <button
                  key={c.id}
                  onClick={() => void selectConversation(c.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#ECECEC] text-[#111111] font-medium'
                      : 'text-[#4B5563] hover:bg-[#EFEFEF] hover:text-[#111111]'
                  }`}
                >
                  <Avatar
                    name={c.name}
                    color={c.avatarColor}
                    size="xs"
                    isGroup={c.type !== 'direct'}
                    status={peerOnline ? 'online' : 'offline'}
                    showPresence={peerOnline}
                    ringColor={active ? 'border-[#ECECEC]' : 'border-[#F8F8F8]'}
                  />
                  <span className="text-[12.5px] truncate flex-1">
                    {c.name}
                  </span>
                  {c.unreadCount > 0 && (
                    <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#F95738] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums shrink-0">
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              );
              })
            )}

            <button
              onClick={() => setNewChatOpen(true)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#9CA3AF] hover:text-[#111111] hover:bg-[#EFEFEF] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New messages</span>
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Footer */}
      <div className="px-3 py-3 border-t border-[#EDEDED] space-y-0.5">
        <button
          onClick={() => setSettingsOpen(true)}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#6B7280] hover:bg-[#EFEFEF] hover:text-[#111111] cursor-pointer"
        >
          <Settings className="h-4 w-4" />
          <span>Settings</span>
        </button>

        <button
          onClick={() => setAuthModalOpen(true)}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#6B7280] hover:bg-[#EFEFEF] hover:text-[#111111] cursor-pointer"
        >
          {me ? (
            <Avatar name={me.displayName} color={me.avatarColor} userId={me.id} size="xs" />
          ) : (
            <span className="h-5 w-5 rounded-full bg-[#E5E7EB]" />
          )}
          <span className="truncate">@handle &amp; Profile</span>
        </button>

        <button
          onClick={signOut}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] text-[#6B7280] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
