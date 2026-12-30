import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  BellOff,
  Calendar,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Grid3X3,
  Info,
  MessageSquare,
  Pencil,
  Phone,
  Settings,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { isSafeHttpUrl, type PublicProfileFullDTO } from '../shared/types.ts';
import { formatLastSeen } from '../lib/theme.ts';
import { Avatar } from './Avatar.tsx';

type ProfileTab = 'media' | 'about';

export function ProfileViewModal() {
  const userId = useChatStore((s) => s.viewingProfileUserId);
  const setUserId = useChatStore((s) => s.setViewingProfileUserId);
  const me = useChatStore((s) => s.me);
  const conversations = useChatStore((s) => s.conversations);
  const mediaByConv = useChatStore((s) => s.mediaByConv);
  const fetchPublicProfile = useChatStore((s) => s.fetchPublicProfile);
  const followUser = useChatStore((s) => s.followUser);
  const unfollowUser = useChatStore((s) => s.unfollowUser);
  const loadSharedMedia = useChatStore((s) => s.loadSharedMedia);
  const setLightboxMedia = useChatStore((s) => s.setLightboxMedia);
  const startCall = useChatStore((s) => s.startCall);
  const toggleMuteConversation = useChatStore((s) => s.toggleMuteConversation);
  const setChatReadReceiptMode = useChatStore((s) => s.setChatReadReceiptMode);
  const createConversation = useChatStore((s) => s.createConversation);
  const selectConversation = useChatStore((s) => s.selectConversation);
  const setAuthModalOpen = useChatStore((s) => s.setAuthModalOpen);
  const setSettingsOpen = useChatStore((s) => s.setSettingsOpen);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const showToast = useChatStore((s) => s.showToast);

  const [profile, setProfile] = useState<PublicProfileFullDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<ProfileTab>('media');
  const [mutualsOpen, setMutualsOpen] = useState(false);

  const isMe = Boolean(userId && me?.id === userId);
  const directConv = userId
    ? conversations.find(
        (c) => c.type === 'direct' && c.participants.some((p) => p.userId === userId),
      ) ?? null
    : null;
  const sharedMedia = directConv ? mediaByConv[directConv.id] ?? [] : [];

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setMutualsOpen(false);
      setTab('media');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setMutualsOpen(false);
    fetchPublicProfile(userId)
      .then((res) => {
        if (!cancelled) setProfile(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, fetchPublicProfile]);

  useEffect(() => {
    if (directConv?.id) {
      void loadSharedMedia(directConv.id);
    }
  }, [directConv?.id, loadSharedMedia]);

  useEffect(() => {
    if (!userId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [userId, setUserId]);

  if (!userId) return null;

  const handleCopyHandle = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(`@${profile.handle}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast(`Copied @${profile.handle}`, 'success');
    } catch {
      showToast('Could not copy handle', 'error');
    }
  };

  const handleToggleFollow = async () => {
    if (!profile || isMe || followBusy) return;
    setFollowBusy(true);
    try {
      const updated = profile.isFollowing
        ? await unfollowUser(profile.id)
        : await followUser(profile.id);
      if (updated) {
        setProfile(updated);
        showToast(
          updated.isFollowing
            ? `Following @${updated.handle}`
            : `Unfollowed @${updated.handle}`,
          'success',
        );
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleMessage = async () => {
    if (!profile) return;
    if (directConv) {
      await selectConversation(directConv.id);
      setUserId(null);
      setRailTab('chats');
      return;
    }
    await createConversation({
      name: profile.displayName,
      type: 'direct',
      folderKey: 'Direct',
      memberIds: [profile.id],
    });
    setUserId(null);
    setRailTab('chats');
  };

  const receiptsOff = directConv
    ? directConv.myEffectiveReadReceiptMode === 'OFF_FOR_ALL' ||
      directConv.myEffectiveReadReceiptMode === 'MUTUAL_OFF'
    : false;

  const handleToggleReadReceipts = async () => {
    if (!directConv) return;
    const nextMode = receiptsOff ? 'ON_FOR_ALL' : 'MUTUAL_OFF';
    await setChatReadReceiptMode(directConv.id, nextMode);
    showToast(
      receiptsOff
        ? 'Read receipts turned on for this chat'
        : 'Read receipts & typing turned off for this chat',
      'success',
    );
  };

  const safeWebsite = profile?.website && isSafeHttpUrl(profile.website) ? profile.website : null;

  return (
    <div
      className="fixed inset-0 bg-white z-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="User profile page"
    >
      {/* Top sticky Instagram-style header */}
      <header className="h-[58px] shrink-0 px-4 sm:px-6 border-b border-[#EDEDED] bg-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setUserId(null)}
            aria-label="Back"
            className="h-9 w-9 rounded-full hover:bg-[#F3F4F6] text-[#111111] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display font-bold text-[15px] text-[#111111] truncate">
              {profile ? `@${profile.handle}` : 'Profile'}
            </span>
            {profile?.accountType === 'business' && (
              <BadgeCheck className="h-4 w-4 text-[#2563EB] shrink-0" />
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {profile && (
            <button
              type="button"
              onClick={() => void handleCopyHandle()}
              className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F5F5] text-[12.5px] font-medium text-[#111111] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#4B5563]" />
              )}
              <span>{copied ? 'Copied' : 'Copy handle'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main scrollable profile canvas */}
      <main className="flex-1 overflow-y-auto thin-scroll bg-white">
        {loading || !profile ? (
          <div className="max-w-3xl mx-auto px-6 py-20 text-center text-sm text-[#6B7280]">
            {loading ? 'Loading profile…' : 'Profile not found.'}
          </div>
        ) : (
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
            {/* Profile Hero Section */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-6 sm:gap-10 pb-8 border-b border-[#EDEDED]">
              <div className="flex justify-center sm:justify-start shrink-0">
                <div className="rounded-full p-1 ring-1 ring-[#E5E7EB] bg-white">
                  <Avatar
                    name={profile.displayName}
                    color={profile.avatarColor}
                    src={profile.avatarUrl}
                    userId={profile.id}
                    size="xl"
                    status={profile.status}
                    showPresence={profile.status === 'online'}
                    ringColor="border-white"
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-4">
                {/* Identity line */}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display font-bold text-[22px] sm:text-[26px] tracking-tight text-[#111111]">
                      {profile.displayName}
                    </h1>
                    {profile.accountType === 'business' && (
                      <BadgeCheck className="h-5 w-5 text-[#2563EB] shrink-0" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6B7280]">
                    <span className="font-mono">@{profile.handle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{profile.accountType} account</span>
                    {profile.status === 'online' ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-medium">Active now</span>
                      </>
                    ) : profile.lastSeen ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatLastSeen(profile.lastSeen)}</span>
                      </>
                    ) : null}
                    {profile.followsYou && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#111111] font-medium">Follows you</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Instagram-style Tabular Stats Row */}
                <div className="flex items-center gap-7 sm:gap-9 pt-1">
                  <div>
                    <div className="font-display font-bold text-[18px] text-[#111111] tabular-nums leading-tight">
                      {profile.followersCount}
                    </div>
                    <div className="text-[12px] text-[#6B7280]">Followers</div>
                  </div>
                  <div>
                    <div className="font-display font-bold text-[18px] text-[#111111] tabular-nums leading-tight">
                      {profile.followingCount}
                    </div>
                    <div className="text-[12px] text-[#6B7280]">Following</div>
                  </div>
                  {!isMe && (
                    <button
                      type="button"
                      onClick={() => profile.mutualsCount > 0 && setMutualsOpen((v) => !v)}
                      className={`text-left ${profile.mutualsCount > 0 ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                    >
                      <div className="font-display font-bold text-[18px] text-[#111111] tabular-nums leading-tight">
                        {profile.mutualsCount}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">Mutuals</div>
                    </button>
                  )}
                </div>

                {/* Bio & Safe Link */}
                <div className="space-y-1.5">
                  <p className="text-[14px] text-[#1F2937] leading-relaxed whitespace-pre-wrap max-w-prose">
                    {profile.bio?.trim() || 'No bio yet.'}
                  </p>
                  {safeWebsite && (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2563EB] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span className="truncate max-w-xs">{safeWebsite.replace(/^https?:\/\//, '')}</span>
                    </a>
                  )}
                </div>

                {/* Mutuals Preview Row */}
                {!isMe && profile.mutuals.length > 0 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setMutualsOpen((v) => !v)}
                      className="flex items-center gap-2.5 text-left group cursor-pointer"
                    >
                      <div className="flex -space-x-2">
                        {profile.mutuals.slice(0, 3).map((m) => (
                          <div key={m.id} className="rounded-full ring-2 ring-white">
                            <Avatar
                              name={m.displayName}
                              color={m.avatarColor}
                              src={m.avatarUrl}
                              userId={m.id}
                              size="xs"
                            />
                          </div>
                        ))}
                      </div>
                      <span className="text-[12.5px] text-[#4B5563] group-hover:text-[#111111]">
                        Followed by{' '}
                        <strong className="font-semibold text-[#111111]">
                          @{profile.mutuals[0].handle}
                        </strong>
                        {profile.mutualsCount > 1 && (
                          <>
                            {' '}and{' '}
                            <strong className="font-semibold text-[#111111]">
                              {profile.mutualsCount - 1}{' '}
                              {profile.mutualsCount - 1 === 1 ? 'other' : 'others'}
                            </strong>
                          </>
                        )}
                      </span>
                    </button>

                    {mutualsOpen && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                        {profile.mutuals.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setUserId(m.id)}
                            className="flex items-center gap-2.5 p-2 rounded-xl border border-[#EDEDED] hover:bg-[#FAFAFA] text-left cursor-pointer"
                          >
                            <Avatar
                              name={m.displayName}
                              color={m.avatarColor}
                              src={m.avatarUrl}
                              userId={m.id}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-[#111111] truncate">
                                {m.displayName}
                              </div>
                              <div className="text-[11.5px] font-mono text-[#6B7280] truncate">
                                @{m.handle}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Action Bar */}
                {isMe ? (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUserId(null);
                        setAuthModalOpen(true);
                      }}
                      className="h-10 px-5 rounded-lg bg-[#111111] hover:bg-[#262626] text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserId(null);
                        setSettingsOpen(true);
                      }}
                      className="h-10 px-4 rounded-lg border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[#111111] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Settings
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={followBusy}
                      onClick={() => void handleToggleFollow()}
                      className={`h-10 px-5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 ${
                        profile.isFollowing
                          ? 'border border-[#D1D5DB] bg-white hover:bg-[#F5F5F5] text-[#111111]'
                          : 'bg-[#111111] hover:bg-[#262626] text-white'
                      }`}
                    >
                      {profile.isFollowing ? (
                        <>
                          <UserCheck className="h-4 w-4" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-4 w-4" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleMessage()}
                      className="h-10 px-5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F5F5F5] text-[#111111] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Message</span>
                    </button>

                    {directConv && (
                      <>
                        <button
                          type="button"
                          onClick={() => void toggleMuteConversation(directConv.id, !directConv.muted)}
                          className={`h-10 px-4 rounded-lg border text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                            directConv.muted
                              ? 'border-[#111111] bg-[#111111]/5 text-[#111111]'
                              : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F5] text-[#111111]'
                          }`}
                        >
                          {directConv.muted ? (
                            <Bell className="h-3.5 w-3.5" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" />
                          )}
                          <span>{directConv.muted ? 'Unmute' : 'Mute'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleReadReceipts()}
                          className={`h-10 px-4 rounded-lg border text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                            receiptsOff
                              ? 'border-[#111111] bg-[#111111]/5 text-[#111111]'
                              : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F5] text-[#111111]'
                          }`}
                        >
                          {receiptsOff ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                          <span>{receiptsOff ? 'Turn on receipts' : 'Turn off receipts'}</span>
                        </button>

                        <button
                          type="button"
                          aria-label="Voice call"
                          title="Voice call"
                          onClick={() => {
                            setUserId(null);
                            void startCall(directConv.id, 'voice');
                          }}
                          className="h-10 w-10 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F5F5] text-[#111111] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Video call"
                          title="Video call"
                          onClick={() => {
                            setUserId(null);
                            void startCall(directConv.id, 'video');
                          }}
                          className="h-10 w-10 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F5F5] text-[#111111] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Video className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center justify-center gap-10 border-b border-[#EDEDED]">
              <button
                type="button"
                onClick={() => setTab('media')}
                className={`h-12 inline-flex items-center gap-2 text-[12.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  tab === 'media'
                    ? 'border-[#111111] text-[#111111]'
                    : 'border-transparent text-[#6B7280] hover:text-[#111111]'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                <span>Shared media</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('about')}
                className={`h-12 inline-flex items-center gap-2 text-[12.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  tab === 'about'
                    ? 'border-[#111111] text-[#111111]'
                    : 'border-transparent text-[#6B7280] hover:text-[#111111]'
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>About this account</span>
              </button>
            </div>

            {/* Tab Content */}
            {tab === 'media' ? (
              <div className="py-8">
                {sharedMedia.filter((m) => m.mimeType.startsWith('image/')).length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <div className="h-12 w-12 rounded-full bg-[#F5F5F5] text-[#9CA3AF] flex items-center justify-center mx-auto">
                      <Grid3X3 className="h-5 w-5" />
                    </div>
                    <h2 className="font-display font-semibold text-[15px] text-[#111111]">
                      No shared media yet
                    </h2>
                    <p className="text-[13px] text-[#6B7280] max-w-sm mx-auto">
                      {directConv
                        ? `Photos and stickers you share with @${profile.handle} will appear here.`
                        : `Start a message with @${profile.handle} to share photos and media.`}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {sharedMedia
                      .filter((m) => m.mimeType.startsWith('image/'))
                      .map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => setLightboxMedia(att)}
                          className="aspect-square overflow-hidden rounded-lg bg-[#F5F5F5] cursor-pointer group"
                        >
                          <img
                            src={att.url}
                            alt={att.fileName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 max-w-lg mx-auto space-y-5">
                <div className="space-y-4">
                  <div className="flex items-start gap-3.5 py-2 border-b border-[#F3F4F6]">
                    <Calendar className="h-4.5 w-4.5 text-[#4B5563] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] font-semibold text-[#111111]">Date joined</div>
                      <div className="text-[13px] text-[#6B7280]">{profile.joinedLabel}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 py-2 border-b border-[#F3F4F6]">
                    <Users className="h-4.5 w-4.5 text-[#4B5563] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] font-semibold text-[#111111]">Account type</div>
                      <div className="text-[13px] text-[#6B7280] capitalize">
                        {profile.accountType} account
                      </div>
                    </div>
                  </div>
                  {profile.gender && (
                    <div className="flex items-start gap-3.5 py-2 border-b border-[#F3F4F6]">
                      <Info className="h-4.5 w-4.5 text-[#4B5563] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[13px] font-semibold text-[#111111]">Details</div>
                        <div className="text-[13px] text-[#6B7280] capitalize">
                          {profile.gender}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-3.5 py-2">
                    <ShieldCheck className="h-4.5 w-4.5 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] font-semibold text-[#111111]">
                        Metadata protection active
                      </div>
                      <p className="text-[12.5px] text-[#6B7280] leading-relaxed mt-0.5">
                        Private email addresses, phone numbers, exact sign-up timestamps, and internal
                        account credentials are stripped server-side and never shared on public profiles.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
