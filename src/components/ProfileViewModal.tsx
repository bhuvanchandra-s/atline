import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BellOff,
  Check,
  Copy,
  Globe,
  MessageSquare,
  Phone,
  Pencil,
  Video,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { isSafeHttpUrl, type PublicUserSearchDTO } from '../shared/types.ts';
import { formatLastSeen } from '../lib/theme.ts';
import { Avatar } from './Avatar.tsx';

type PublicProfileFull = PublicUserSearchDTO & {
  roleTitle?: string;
  lastSeen?: string | null;
};

export function ProfileViewModal() {
  const userId = useChatStore((s) => s.viewingProfileUserId);
  const setUserId = useChatStore((s) => s.setViewingProfileUserId);
  const me = useChatStore((s) => s.me);
  const conversations = useChatStore((s) => s.conversations);
  const fetchPublicProfile = useChatStore((s) => s.fetchPublicProfile);
  const startCall = useChatStore((s) => s.startCall);
  const toggleMuteConversation = useChatStore((s) => s.toggleMuteConversation);
  const createConversation = useChatStore((s) => s.createConversation);
  const setAuthModalOpen = useChatStore((s) => s.setAuthModalOpen);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const showToast = useChatStore((s) => s.showToast);

  const [profile, setProfile] = useState<PublicProfileFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const isMe = Boolean(userId && me?.id === userId);
  const directConv = userId
    ? conversations.find(
        (c) => c.type === 'direct' && c.participants.some((p) => p.userId === userId),
      ) ?? null
    : null;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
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

  const handleMessage = async () => {
    if (!profile) return;
    if (directConv) {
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
  };

  const safeWebsite = profile?.website && isSafeHttpUrl(profile.website) ? profile.website : null;

  return (
    <div
      className="fixed inset-0 bg-[#111111]/45 backdrop-blur-[3px] flex items-center justify-center p-4 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setUserId(null);
      }}
    >
      <div className="bg-white rounded-3xl border border-[#EAEAEA] shadow-2xl w-full max-w-[420px] overflow-hidden">
        {/* Top cover banner */}
        <div className="relative h-24 bg-[#111111]">
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
              backgroundSize: '18px 18px',
            }}
          />
          <button
            type="button"
            onClick={() => setUserId(null)}
            aria-label="Close profile"
            className="absolute top-3 right-3 h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pb-6 -mt-12 relative">
          {loading || !profile ? (
            <div className="pt-14 pb-8 text-center text-sm text-[#6B7280]">
              {loading ? 'Loading profile…' : 'Profile not found.'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Avatar + Copy Handle */}
              <div className="flex items-end justify-between gap-3">
                <div className="rounded-full ring-4 ring-white bg-white shadow-sm">
                  <Avatar
                    name={profile.displayName}
                    color={profile.avatarColor}
                    src={profile.avatarUrl}
                    userId={profile.id}
                    size="xl"
                    status={profile.status}
                    showPresence
                    ringColor="border-white"
                  />
                </div>
                <div className="flex items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyHandle()}
                    className="h-8.5 px-3 rounded-full border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[12px] font-medium text-[#111111] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy @'}</span>
                  </button>
                  {isMe && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserId(null);
                        setAuthModalOpen(true);
                      }}
                      className="h-8.5 px-3.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Identity */}
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-bold text-[20px] tracking-tight text-[#111111]">
                    {profile.displayName}
                  </h2>
                  {profile.accountType === 'business' && (
                    <BadgeCheck className="h-4.5 w-4.5 text-[#3B82F6] shrink-0" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[12.5px]">
                  <span className="font-mono text-[#6B7280]">@{profile.handle}</span>
                  <span className="text-[#D1D5DB]">·</span>
                  <span
                    className={`font-medium ${
                      profile.status === 'online' ? 'text-emerald-600' : 'text-[#9CA3AF]'
                    }`}
                  >
                    {profile.status === 'online'
                      ? 'Active now'
                      : formatLastSeen(profile.lastSeen ?? null)}
                  </span>
                </div>
              </div>

              {/* Bio */}
              <div className="rounded-2xl bg-[#F8F8F8] border border-[#F0F0F0] p-3.5 space-y-2">
                <p className="text-[13px] text-[#374151] leading-relaxed whitespace-pre-wrap">
                  {profile.bio?.trim() || 'No bio added yet.'}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[#6B7280]">
                  <span className="capitalize">{profile.accountType} account</span>
                  {profile.gender && (
                    <>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="capitalize">{profile.gender}</span>
                    </>
                  )}
                  {safeWebsite && (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
                    >
                      <Globe className="h-3 w-3" />
                      <span className="truncate max-w-[180px]">{safeWebsite.replace(/^https?:\/\//, '')}</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Instagram-style Action Bar */}
              {!isMe && (
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleMessage()}
                    className="py-2.5 rounded-2xl bg-[#111111] hover:bg-[#262626] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Message</span>
                  </button>
                  <button
                    type="button"
                    disabled={!directConv}
                    onClick={() => {
                      if (!directConv) return;
                      setUserId(null);
                      void startCall(directConv.id, 'voice');
                    }}
                    className="py-2.5 rounded-2xl bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-40 text-[#111111] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                  >
                    <Phone className="h-4 w-4" />
                    <span>Call</span>
                  </button>
                  <button
                    type="button"
                    disabled={!directConv}
                    onClick={() => {
                      if (!directConv) return;
                      setUserId(null);
                      void startCall(directConv.id, 'video');
                    }}
                    className="py-2.5 rounded-2xl bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-40 text-[#111111] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                  >
                    <Video className="h-4 w-4" />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    disabled={!directConv}
                    onClick={() => {
                      if (!directConv) return;
                      void toggleMuteConversation(directConv.id, !directConv.muted);
                    }}
                    className="py-2.5 rounded-2xl bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-40 text-[#111111] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                  >
                    <BellOff className="h-4 w-4" />
                    <span>{directConv?.muted ? 'Unmute' : 'Mute'}</span>
                  </button>
                </div>
              )}

              <p className="text-[11px] text-center text-[#9CA3AF]">
                Email and phone number stay private for every user.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
