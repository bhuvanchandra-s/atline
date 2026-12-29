import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  AtSign,
  BadgeCheck,
  Bell,
  Building2,
  Check,
  Compass,
  ExternalLink,
  Heart,
  HelpCircle,
  Menu,
  MessageCircle,
  MessageSquare,
  Pin,
  PinOff,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { usePreferencesStore } from '../store/usePreferencesStore.ts';
import {
  BUSINESS_ACCOUNTS,
  getProfileHandle,
  mergeDirectory,
  toHandle,
  type HandleDirectoryEntry,
} from '../lib/handles.ts';
import type { PublicUserSearchDTO } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';
import { formatListTime } from '../lib/theme.ts';

function TopHeader({ title }: { title: string }) {
  const me = useChatStore((s) => s.me);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const setAuthModalOpen = useChatStore((s) => s.setAuthModalOpen);
  const setSettingsOpen = useChatStore((s) => s.setSettingsOpen);
  const setMobileNavOpen = useChatStore((s) => s.setMobileNavOpen);
  const chatDrawerOpen = useChatStore((s) => s.chatDrawerOpen);
  const setChatDrawerOpen = useChatStore((s) => s.setChatDrawerOpen);

  return (
    <header className="h-[58px] shrink-0 px-4 sm:px-6 border-b border-[#EDEDED] bg-white flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation"
          className="md:hidden h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#111111] flex items-center justify-center cursor-pointer shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>
        <h1 className="font-display font-bold text-[16px] text-[#111111] truncate">{title}</h1>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {!chatDrawerOpen && (
          <button
            onClick={() => setChatDrawerOpen(true)}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat
          </button>
        )}
        <button
          onClick={() => setSettingsOpen(true)}
          title="Help & Settings"
          aria-label="Help and settings"
          className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
        <button
          onClick={() => setRailTab('notifications')}
          title="Notifications"
          aria-label="Notifications"
          className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
        >
          <Bell className="h-4 w-4" />
        </button>

        {me && (
          <button
            onClick={() => setAuthModalOpen(true)}
            className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full hover:bg-[#F5F5F5] border border-[#EDEDED] transition-colors cursor-pointer"
          >
            <Avatar name={me.displayName} color={me.avatarColor} src={me.avatarUrl} userId={me.id} size="xs" />
            <span className="text-[12.5px] font-medium text-[#111111] hidden sm:inline">
              {me.displayName}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}

export function HomeWorkspace() {
  const railTab = useChatStore((s) => s.railTab);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const me = useChatStore((s) => s.me);
  const profiles = useChatStore((s) => s.profiles);
  const conversations = useChatStore((s) => s.conversations);
  const selectConversation = useChatStore((s) => s.selectConversation);
  const createConversation = useChatStore((s) => s.createConversation);
  const togglePinConversation = useChatStore((s) => s.togglePinConversation);
  const setAuthModalOpen = useChatStore((s) => s.setAuthModalOpen);
  const showToast = useChatStore((s) => s.showToast);
  const requests = useChatStore((s) => s.messageRequests);
  const handleAcceptRequest = useChatStore((s) => s.acceptMessageRequest);
  const handleDeclineRequest = useChatStore((s) => s.declineMessageRequest);
  const authMode = useChatStore((s) => s.authMode);
  const searchUsers = useChatStore((s) => s.searchUsers);
  const setNewChatOpen = useChatStore((s) => s.setNewChatOpen);
  const setViewingProfileUserId = useChatStore((s) => s.setViewingProfileUserId);
  const toggleArchiveConversation = useChatStore((s) => s.toggleArchiveConversation);

  const userProfiles = usePreferencesStore((s) => s.userProfiles);

  const [dirSearch, setDirSearch] = useState('');
  const [dirFilter, setDirFilter] = useState<'all' | 'people' | 'business'>('all');
  const [quickTab, setQuickTab] = useState<'pinned' | 'recent'>('pinned');
  const [remoteResults, setRemoteResults] = useState<PublicUserSearchDTO[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  useEffect(() => {
    if (authMode !== 'new-user') {
      setRemoteResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingUsers(true);
      void searchUsers(dirSearch.trim())
        .then((users) => {
          if (!cancelled) setRemoteResults(users);
        })
        .finally(() => {
          if (!cancelled) setSearchingUsers(false);
        });
    }, dirSearch.trim() ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [authMode, dirSearch, searchUsers]);

  const directory = useMemo(() => {
    if (authMode === 'new-user') {
      const realEntries: (HandleDirectoryEntry & { avatarUrl?: string | null; matchedBy?: PublicUserSearchDTO['matchedBy'] })[] =
        remoteResults.map((u) => ({
          id: `real-${u.id}`,
          handle: u.handle,
          displayName: u.displayName,
          email: '',
          avatarColor: u.avatarColor || '#111111',
          avatarUrl: u.avatarUrl,
          roleTitle: u.accountType === 'business' ? 'Business Account' : 'Atline member',
          isBusiness: u.accountType === 'business',
          verified: false,
          website: u.website || undefined,
          bio: u.bio?.trim() || `Message @${u.handle} directly on Atline.`,
          linkedUserId: u.id,
          matchedBy: u.matchedBy,
        }));
      return [...realEntries, ...BUSINESS_ACCOUNTS];
    }
    return mergeDirectory(profiles).map((entry) => {
      if (!entry.linkedUserId) return entry;
      const extra = userProfiles[entry.linkedUserId];
      if (!extra) return entry;
      return {
        ...entry,
        bio: extra.bio?.trim() ? extra.bio.trim() : entry.bio,
      };
    });
  }, [authMode, remoteResults, profiles, userProfiles]);

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase().replace(/^@/, '');
    return directory.filter((entry) => {
      if (dirFilter === 'people' && entry.isBusiness) return false;
      if (dirFilter === 'business' && !entry.isBusiness) return false;
      // Real users returned by server search already match handle, name, email, or phone
      if (authMode === 'new-user' && entry.id.startsWith('real-')) return true;
      if (!q) return true;
      return (
        entry.handle.toLowerCase().includes(q) ||
        entry.displayName.toLowerCase().includes(q) ||
        entry.roleTitle.toLowerCase().includes(q) ||
        (entry.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [directory, dirSearch, dirFilter, authMode]);

  const openChatWithEntry = async (entry: HandleDirectoryEntry) => {
    const existing = conversations.find(
      (c) =>
        (entry.linkedUserId &&
          c.type === 'direct' &&
          c.participants.some((p) => p.userId === entry.linkedUserId)) ||
        c.name.toLowerCase() === entry.displayName.toLowerCase() ||
        c.name.toLowerCase() === `@${entry.handle}`.toLowerCase(),
    );
    if (existing) {
      await selectConversation(existing.id);
      return;
    }
    await createConversation({
      name: entry.displayName,
      type: 'direct',
      folderKey: entry.isBusiness ? 'Sales' : 'Channels',
      memberIds: entry.linkedUserId ? [entry.linkedUserId] : [],
    });
    showToast(`Started private chat with @${entry.handle}`, 'success');
  };

  /* ───── DISCOVER (@handles, People, Businesses) ───── */
  if (railTab === 'discover') {
    return (
      <main className="flex-1 min-w-0 bg-white flex flex-col h-full overflow-hidden">
        <TopHeader title="Discover @handles" />
        <div className="flex-1 overflow-y-auto thin-scroll px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search @username, creator, or verified business…"
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/20 focus:bg-white text-[13.5px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F5] shrink-0">
                {(['all', 'people', 'business'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setDirFilter(k)}
                    className={`px-3 py-1 rounded-lg text-[12px] font-medium capitalize cursor-pointer transition-colors ${
                      dirFilter === k
                        ? 'bg-white text-[#111111] shadow-sm'
                        : 'text-[#6B7280] hover:text-[#111111]'
                    }`}
                  >
                    {k === 'business' ? 'Businesses' : k}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[12px] text-[#6B7280] flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#111111]" />
              Connect with anyone using your <strong className="text-[#111111]">@handle</strong> — no phone number required to chat, or find friends by phone optionally.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredDirectory.map((entry) => {
                const extraEntry = entry as HandleDirectoryEntry & {
                  avatarUrl?: string | null;
                  matchedBy?: PublicUserSearchDTO['matchedBy'];
                };
                const gender = entry.linkedUserId ? userProfiles[entry.linkedUserId]?.gender : undefined;
                const matchHint =
                  dirSearch.trim() && extraEntry.matchedBy === 'phone'
                    ? 'Found by phone'
                    : dirSearch.trim() && extraEntry.matchedBy === 'email'
                      ? 'Found by email'
                      : null;
                return (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#D4D4D4] transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={entry.displayName}
                            color={entry.avatarColor}
                            src={extraEntry.avatarUrl}
                            userId={entry.linkedUserId}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display font-semibold text-[14px] text-[#111111] truncate">
                                {entry.displayName}
                              </span>
                              {entry.verified && (
                                <BadgeCheck className="h-4 w-4 text-[#3B82F6] shrink-0" />
                              )}
                            </div>
                            <div className="text-[12px] text-[#6B7280] font-mono truncate">
                              @{entry.handle}
                              {gender ? ` · ${gender.charAt(0).toUpperCase() + gender.slice(1)}` : ''}
                            </div>
                          </div>
                        </div>
                        {entry.isBusiness && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#111111] text-[10.5px] font-medium shrink-0">
                            Business
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#4B5563] mt-2.5 leading-relaxed">
                        {entry.bio}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#F3F4F6]">
                      <span className="text-[11px] text-[#9CA3AF] truncate">
                        {matchHint ?? entry.category ?? entry.roleTitle}
                      </span>
                      <button
                        onClick={() => void openChatWithEntry(entry)}
                        className="px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer shrink-0"
                      >
                        Message
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {filteredDirectory.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] py-10 px-6 text-center space-y-2.5">
                <p className="text-[13px] text-[#6B7280]">
                  {searchingUsers
                    ? 'Searching Atline directory…'
                    : dirSearch.trim()
                      ? `No match for "${dirSearch.trim()}" — ask your friend to sign up on Atline or check their @handle.`
                      : 'No contacts yet. Search any @handle, name, email, or phone number.'}
                </p>
                <button
                  onClick={() => setNewChatOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Start a message
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  /* ───── VERIFIED BUSINESSES ───── */
  if (railTab === 'businesses') {
    return (
      <main className="flex-1 min-w-0 bg-white flex flex-col h-full overflow-hidden">
        <TopHeader title="Business Accounts" />
        <div className="flex-1 overflow-y-auto thin-scroll px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3B82F6] uppercase tracking-wider mb-1">
                  <Building2 className="h-3.5 w-3.5" />
                  Verified Business Profiles
                </div>
                <h2 className="font-display font-bold text-[18px] text-[#111111]">
                  Turn your profile into a Business Account
                </h2>
                <p className="text-[12.5px] text-[#6B7280] mt-1">
                  Let customers DM your <strong className="text-[#111111]">@handle</strong> directly with starter prompts, email, and website—phone number optional.
                </p>
              </div>
              <button
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12.5px] font-medium shrink-0 cursor-pointer"
              >
                Set up business
              </button>
            </div>

            <div className="space-y-3">
              {BUSINESS_ACCOUNTS.map((biz) => (
                <div
                  key={biz.id}
                  className="rounded-2xl border border-[#EAEAEA] bg-white p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar name={biz.displayName} color={biz.avatarColor} size="lg" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-display font-bold text-[15px] text-[#111111]">
                            {biz.displayName}
                          </h3>
                          <BadgeCheck className="h-4 w-4 text-[#3B82F6]" />
                        </div>
                        <div className="text-[12px] text-[#6B7280] font-mono">
                          @{biz.handle} · {biz.email}
                        </div>
                        {biz.website && (
                          <a
                            href={biz.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11.5px] text-[#3B82F6] hover:underline mt-0.5"
                          >
                            {biz.website.replace(/^https?:\/\//, '')}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => void openChatWithEntry(biz)}
                      className="px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer shrink-0"
                    >
                      Start chat
                    </button>
                  </div>

                  <p className="text-[13px] text-[#4B5563] leading-relaxed">{biz.bio}</p>

                  {biz.quickReplies && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {biz.quickReplies.map((qr) => (
                        <button
                          key={qr}
                          onClick={() => void openChatWithEntry(biz)}
                          className="px-3 py-1 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[11.5px] text-[#374151] cursor-pointer transition-colors"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  /* ───── MESSAGE REQUESTS ───── */
  if (railTab === 'requests') {
    // Also surface real incoming 1-on-1 conversations where the other person messaged first and the user has unread messages
    const realIncomingRequests =
      authMode === 'new-user'
        ? conversations.filter((c) => {
            if (c.type !== 'direct' || c.archived) return false;
            const peer = c.participants.find((p) => p.userId !== me?.id);
            if (!peer || !c.lastMessage) return false;
            return c.lastMessage.senderId === peer.userId && c.unreadCount > 0;
          })
        : [];
    const totalCount = requests.length + realIncomingRequests.length;

    return (
      <main className="flex-1 min-w-0 bg-white flex flex-col h-full overflow-hidden">
        <TopHeader title="Message Requests" />
        <div className="flex-1 overflow-y-auto thin-scroll px-6 py-6">
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-[#6B7280] max-w-md">
                Messages from new people to <strong className="text-[#111111]">@{me ? getProfileHandle(me) : 'handle'}</strong> appear here. Your email, phone number, and read receipts stay private until you accept.
              </p>
              {requests.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      requests.forEach((r) => void handleAcceptRequest(r));
                      showToast('Accepted all pending requests', 'success');
                    }}
                    className="px-3 py-1 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11.5px] font-medium cursor-pointer"
                  >
                    Accept all
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requests.forEach((r) => handleDeclineRequest(r));
                    }}
                    className="px-3 py-1 rounded-full border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[#4B5563] text-[11.5px] font-medium cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {totalCount === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-[#E5E7EB] space-y-2">
                <div className="text-sm font-medium text-[#111111]">You&apos;re all caught up</div>
                <p className="text-xs text-[#9CA3AF]">
                  No pending message requests right now.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {realIncomingRequests.map((c) => {
                  const peer = c.participants.find((p) => p.userId !== me?.id);
                  const peerHandle = peer?.handle || toHandle(c.name);
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (peer) setViewingProfileUserId(peer.userId);
                        }}
                        className="flex items-start gap-3 min-w-0 text-left cursor-pointer group"
                      >
                        <Avatar name={c.name} color={c.avatarColor} src={c.avatarUrl} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-display font-semibold text-[14px] text-[#111111] group-hover:underline">
                              {c.name}
                            </span>
                            <span className="text-[11.5px] font-mono text-[#9CA3AF]">
                              @{peerHandle}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#4B5563] mt-1 leading-relaxed truncate max-w-md">
                            {c.lastMessage?.content || 'Sent you a message'}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void selectConversation(c.id);
                            setRailTab('chats');
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept &amp; Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleArchiveConversation(c.id, true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[#4B5563] text-[12px] font-medium cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Hide
                        </button>
                      </div>
                    </div>
                  );
                })}

                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar name={r.senderName} color={r.avatarColor} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-semibold text-[14px] text-[#111111]">
                            {r.senderName}
                          </span>
                          {r.isBusiness && <BadgeCheck className="h-3.5 w-3.5 text-[#3B82F6]" />}
                          <span className="text-[11.5px] font-mono text-[#9CA3AF]">
                            @{r.handle} · {r.sentAt}
                          </span>
                        </div>
                        <p className="text-[13px] text-[#4B5563] mt-1 leading-relaxed">
                          {r.preview}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleAcceptRequest(r)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineRequest(r)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[#4B5563] text-[12px] font-medium cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  /* ───── HOME DASHBOARD (Empty New-User Home OR Active Quick Access) ───── */
  const activeThreads = conversations.filter((c) => !c.archived);
  const pinnedThreads = activeThreads.filter((c) => c.pinned);
  const unpinnedThreads = activeThreads.filter((c) => !c.pinned);

  const hasPhotoOrBio = Boolean(me?.avatarUrl || me?.bio?.trim());
  const recommendedPeople = directory.filter((e) => !e.isBusiness && e.linkedUserId !== me?.id).slice(0, 3);

  if (authMode === 'new-user' && activeThreads.length === 0) {
    return (
      <main className="flex-1 min-w-0 bg-white flex flex-col h-full overflow-hidden">
        <TopHeader title="Home" />

        <div className="flex-1 overflow-y-auto thin-scroll px-6 py-8">
          <div className="max-w-3xl mx-auto space-y-8">
            {/* Calm Empty Welcome */}
            <div className="rounded-3xl border border-[#EAEAEA] bg-[#FAFAFA] p-7 sm:p-9 text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#EAEAEA] text-[11.5px] font-mono text-[#6B7280]">
                <AtSign className="h-3 w-3 text-[#111111]" />
                @{me ? getProfileHandle(me) : 'you'}
              </div>
              <h2 className="font-display font-bold text-[22px] sm:text-[26px] tracking-tight text-[#111111]">
                Your inbox is quiet
              </h2>
              <p className="text-[13.5px] text-[#6B7280] max-w-md mx-auto leading-relaxed">
                Start your first conversation with a verified business or someone below — use @handles directly, with optional phone friend discovery.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={() => setNewChatOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[13px] font-medium cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Start a message
                </button>
                <button
                  onClick={() => setRailTab('discover')}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#111111] text-[13px] font-medium cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Discover @handles
                </button>
              </div>
            </div>

            {/* Minimal 3-Step Getting Started Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex items-center gap-3">
                <span className="h-6 w-6 rounded-full bg-[#111111] text-white flex items-center justify-center shrink-0">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#111111]">Claim @handle</div>
                  <div className="text-[11px] text-[#9CA3AF]">Done · phone optional</div>
                </div>
              </div>
              <button
                onClick={() => setAuthModalOpen(true)}
                className="rounded-2xl border border-[#EAEAEA] bg-white hover:bg-[#FAFAFA] p-4 flex items-center gap-3 text-left cursor-pointer transition-colors"
              >
                <span
                  className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-semibold ${
                    hasPhotoOrBio ? 'bg-[#111111] text-white' : 'bg-[#F3F4F6] text-[#6B7280]'
                  }`}
                >
                  {hasPhotoOrBio ? <Check className="h-3.5 w-3.5" /> : '2'}
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#111111]">Add photo &amp; bio</div>
                  <div className="text-[11px] text-[#9CA3AF]">
                    {hasPhotoOrBio ? 'Profile updated' : 'Help people recognize you'}
                  </div>
                </div>
              </button>
              <button
                onClick={() => setNewChatOpen(true)}
                className="rounded-2xl border border-[#EAEAEA] bg-white hover:bg-[#FAFAFA] p-4 flex items-center gap-3 text-left cursor-pointer transition-colors"
              >
                <span className="h-6 w-6 rounded-full bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center shrink-0 text-[11px] font-semibold">
                  3
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#111111]">Send first message</div>
                  <div className="text-[11px] text-[#9CA3AF]">Pick a suggestion below</div>
                </div>
              </button>
            </div>

            {/* Recommended Businesses */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-[14.5px] text-[#111111]">
                  Recommended businesses
                </h3>
                <button
                  onClick={() => setRailTab('businesses')}
                  className="text-[12px] text-[#6B7280] hover:text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                >
                  See all
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {BUSINESS_ACCOUNTS.map((biz) => (
                  <div
                    key={biz.id}
                    className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={biz.displayName} color={biz.avatarColor} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-display font-semibold text-[13px] text-[#111111] truncate">
                              {biz.displayName}
                            </span>
                            <BadgeCheck className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
                          </div>
                          <div className="text-[11px] font-mono text-[#9CA3AF] truncate">
                            @{biz.handle}
                          </div>
                        </div>
                      </div>
                      <p className="text-[12px] text-[#6B7280] mt-2.5 line-clamp-2 leading-relaxed">
                        {biz.bio}
                      </p>
                    </div>
                    <button
                      onClick={() => void openChatWithEntry(biz)}
                      className="w-full py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Message
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Suggested People */}
            {recommendedPeople.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-[14.5px] text-[#111111]">
                    Suggested people
                  </h3>
                  <button
                    onClick={() => setRailTab('discover')}
                    className="text-[12px] text-[#6B7280] hover:text-[#111111] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Explore
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="divide-y divide-[#EDEDED] rounded-2xl border border-[#EAEAEA] bg-white overflow-hidden">
                  {recommendedPeople.map((person) => (
                    <div
                      key={person.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={person.displayName}
                          color={person.avatarColor}
                          src={(person as HandleDirectoryEntry & { avatarUrl?: string | null }).avatarUrl}
                          userId={person.linkedUserId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-semibold text-[13px] text-[#111111] truncate">
                            {person.displayName}
                          </div>
                          <div className="text-[11.5px] text-[#6B7280] truncate">
                            <span className="font-mono">@{person.handle}</span> · {person.roleTitle}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => void openChatWithEntry(person)}
                        className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] hover:bg-[#111111] hover:border-[#111111] hover:text-white text-[12px] font-medium text-[#111111] cursor-pointer shrink-0 transition-colors"
                      >
                        Message
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 min-w-0 bg-white flex flex-col h-full overflow-hidden">
      <TopHeader title="Dashboard" />

      <div className="flex-1 overflow-y-auto thin-scroll px-6 py-5">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* 3 Stat Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4">
              <div className="text-[11px] font-medium text-[#9CA3AF]">Pinned</div>
              <div className="mt-2 font-display font-bold text-[18px] text-[#111111] tabular-nums">
                {pinnedThreads.length}{' '}
                <span className="text-[13px] font-normal text-[#6B7280]">quick chats</span>
              </div>
            </div>
            <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4">
              <div className="text-[11px] font-medium text-[#9CA3AF]">Businesses</div>
              <div className="mt-2 font-display font-bold text-[18px] text-[#111111] tabular-nums">
                {BUSINESS_ACCOUNTS.length}{' '}
                <span className="text-[13px] font-normal text-[#6B7280]">verified</span>
              </div>
            </div>
            <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4">
              <div className="text-[11px] font-medium text-[#9CA3AF]">Requests</div>
              <div className="mt-2 font-display font-bold text-[18px] text-[#111111] tabular-nums">
                {requests.length}{' '}
                <span className="text-[13px] font-normal text-[#6B7280]">pending</span>
              </div>
            </div>
          </div>

          {/* Hero Card */}
          <div className="rounded-2xl border border-[#EAEAEA] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="max-w-md">
              <h2 className="font-display font-bold text-[16px] text-[#111111]">
                Chat by @handle · phone optional
              </h2>
              <p className="text-[12.5px] text-[#6B7280] mt-1 leading-relaxed">
                Meet strangers, creators, and verified businesses safely with authenticated accounts and per-chat read receipts.
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setRailTab('discover')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Find @handle
                </button>
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[#111111] text-[12px] font-medium cursor-pointer"
                >
                  <AtSign className="h-3.5 w-3.5" />
                  Edit profile
                </button>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 shrink-0 pr-2">
              {BUSINESS_ACCOUNTS.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="h-11 w-11 rounded-2xl bg-[#F5F5F5] border border-[#EAEAEA] flex items-center justify-center"
                  title={`@${b.handle}`}
                >
                  <Avatar name={b.displayName} color={b.avatarColor} size="sm" />
                </div>
              ))}
            </div>
          </div>

          {/* 2 Quick Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4.5 flex flex-col justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-[#9CA3AF]">Business Directory</div>
                <div className="font-display font-semibold text-[14.5px] text-[#111111] mt-1">
                  Message verified brands like @videsigns
                </div>
                <div className="text-[12px] text-[#6B7280] mt-0.5">
                  Instant starter prompts &amp; no spam calls
                </div>
              </div>
              <button
                onClick={() => setRailTab('businesses')}
                className="self-start inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
              >
                Browse businesses
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#EAEAEA] bg-white p-4.5 flex flex-col justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-[#9CA3AF]">Stranger Safety</div>
                <div className="font-display font-semibold text-[14.5px] text-[#111111] mt-1">
                  {requests.length} new message requests waiting
                </div>
                <div className="text-[12px] text-[#6B7280] mt-0.5">
                  Review before revealing read receipts or online status
                </div>
              </div>
              <button
                onClick={() => setRailTab('requests')}
                className="self-start inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
              >
                Review requests
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Quick Access: Pinned Chats & Recent Threads */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setQuickTab('pinned')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    quickTab === 'pinned'
                      ? 'bg-[#F3F4F6] text-[#111111]'
                      : 'text-[#6B7280] hover:text-[#111111]'
                  }`}
                >
                  <Pin className="h-3 w-3" />
                  Quick access
                  <span className="font-mono text-[10.5px] text-[#9CA3AF]">
                    {pinnedThreads.length}
                  </span>
                </button>
                <button
                  onClick={() => setQuickTab('recent')}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    quickTab === 'recent'
                      ? 'bg-[#F3F4F6] text-[#111111]'
                      : 'text-[#6B7280] hover:text-[#111111]'
                  }`}
                >
                  Recent threads
                </button>
              </div>
            </div>

            {quickTab === 'pinned' ? (
              <div className="space-y-3">
                {pinnedThreads.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pinnedThreads.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-[#F5F5F5] p-4 flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={c.name}
                              color={c.avatarColor}
                              src={c.avatarUrl}
                              size="sm"
                              isGroup={c.type !== 'direct'}
                            />
                            <div className="min-w-0">
                              <div className="font-display font-semibold text-[13.5px] text-[#111111] truncate">
                                {c.name}
                              </div>
                              <div className="text-[11px] text-[#9CA3AF]">
                                {c.lastMessage ? formatListTime(c.lastMessage.createdAt) : 'Pinned'}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => void togglePinConversation(c.id, false)}
                            title="Unpin from quick access"
                            aria-label={`Unpin ${c.name}`}
                            className="p-1.5 rounded-full text-[#9CA3AF] hover:bg-white hover:text-[#111111] cursor-pointer shrink-0"
                          >
                            <PinOff className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="text-[12.5px] text-[#4B5563] line-clamp-2">
                          {c.lastMessage?.content || 'Open to continue this conversation.'}
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-[#EDEDED]">
                          <span className="text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                            {c.unreadCount > 0 ? `${c.unreadCount} unread` : `${c.memberCount} members`}
                          </span>
                          <button
                            onClick={() => void selectConversation(c.id)}
                            className="px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            Open chat
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center space-y-2">
                    <Pin className="h-5 w-5 text-[#9CA3AF] mx-auto" />
                    <div className="text-[13px] font-medium text-[#111111]">
                      Pin your favorite chats for quick access
                    </div>
                    <p className="text-[12px] text-[#6B7280] max-w-sm mx-auto">
                      Pin any conversation from the buttons below or inside a chat&apos;s &bull;&bull;&bull; menu.
                    </p>
                  </div>
                )}

                {unpinnedThreads.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-[#9CA3AF] mr-1">Quick pin:</span>
                    {unpinnedThreads.slice(0, 5).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => void togglePinConversation(c.id, true)}
                        className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-white border border-[#EAEAEA] hover:border-[#111111]/40 hover:bg-[#F8F8F8] text-[11.5px] text-[#374151] cursor-pointer transition-colors"
                      >
                        <Pin className="h-2.5 w-2.5 text-[#9CA3AF]" />
                        <span className="truncate max-w-[140px]">{c.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeThreads.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-[#EAEAEA] bg-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={c.name} color={c.avatarColor} src={c.avatarUrl} size="sm" isGroup={c.type !== 'direct'} />
                        <div className="min-w-0">
                          <div className="font-display font-semibold text-[13.5px] text-[#111111] truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF]">
                            {c.lastMessage ? formatListTime(c.lastMessage.createdAt) : 'Active'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => void togglePinConversation(c.id, !c.pinned)}
                        title={c.pinned ? 'Unpin chat' : 'Pin to quick access'}
                        className={`p-1.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                          c.pinned
                            ? 'text-[#111111] bg-[#F3F4F6]'
                            : 'text-[#9CA3AF] hover:bg-[#F5F5F5] hover:text-[#111111]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="text-[12.5px] text-[#4B5563] line-clamp-2">
                      {c.lastMessage?.content || 'Open to view conversation history.'}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-[#F3F4F6]">
                      <div className="flex items-center gap-3 text-[11.5px] text-[#6B7280] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3 w-3" />
                          {Math.max(2, c.memberCount * 3)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3 w-3" />
                          {c.memberCount}
                        </span>
                      </div>
                      <button
                        onClick={() => void selectConversation(c.id)}
                        className="px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11.5px] font-medium cursor-pointer"
                      >
                        Go to thread
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
