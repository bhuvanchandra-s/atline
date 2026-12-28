import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Trash2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { Avatar } from './Avatar.tsx';
import { formatDuration } from '../lib/theme.ts';

function Backdrop({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 bg-[#111111]/40 backdrop-blur-[3px] flex items-center justify-center p-4 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

export function CreatePollModal() {
  const open = useChatStore((s) => s.pollModalOpen);
  const setOpen = useChatStore((s) => s.setPollModalOpen);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const createPoll = useChatStore((s) => s.createPoll);

  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['Satisfied', 'Not Satisfied']);
  const [allowMultiple, setAllowMultiple] = useState(false);

  if (!open || !activeConversationId) return null;

  const canSubmit =
    question.trim().length >= 3 &&
    options.map((o) => o.trim()).filter(Boolean).length >= 2;

  return (
    <Backdrop onClose={() => setOpen(false)}>
      <div className="bg-white rounded-2xl border border-[#EAEAEA] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDEDED] flex items-center justify-between">
          <h3 className="font-display font-semibold text-[15px] text-[#111111]">
            New poll
          </h3>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-full text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111111] cursor-pointer"
            aria-label="Close poll dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="p-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            void createPoll(
              activeConversationId,
              question.trim(),
              options.map((o) => o.trim()).filter(Boolean),
              allowMultiple,
            );
            setQuestion('');
            setOptions(['Satisfied', 'Not Satisfied']);
            setAllowMultiple(false);
          }}
        >
          <div>
            <label className="block text-xs font-medium text-[#6B7280] mb-1.5">
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Which direction should we ship?"
              className="w-full h-10 px-3.5 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/30 focus:bg-white text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#6B7280]">
              Options
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 h-9.5 px-3.5 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/30 focus:bg-white text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions(options.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-full text-[#9CA3AF] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    aria-label={`Remove option ${idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <button
                type="button"
                onClick={() => setOptions([...options, ''])}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#111111] hover:opacity-75 cursor-pointer pt-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Add option
              </button>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="rounded accent-[#111111]"
            />
            Allow multiple choices
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EDEDED]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-5 py-2 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-35 text-white text-xs font-medium cursor-pointer"
            >
              Post poll
            </button>
          </div>
        </form>
      </div>
    </Backdrop>
  );
}

export function InviteModal() {
  const open = useChatStore((s) => s.inviteModalOpen);
  const setOpen = useChatStore((s) => s.setInviteModalOpen);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const showToast = useChatStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);

  const conv = conversations.find((c) => c.id === activeConversationId);
  if (!open || !conv) return null;

  const inviteUrl = `${window.location.origin}/?invite=${conv.inviteCode}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showToast('Invite link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(`Code: ${conv.inviteCode}`, 'info');
    }
  };

  return (
    <Backdrop onClose={() => setOpen(false)}>
      <div className="bg-white rounded-2xl border border-[#EAEAEA] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-[15px] text-[#111111]">
              Invite to {conv.name}
            </h3>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-full text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111111] cursor-pointer"
              aria-label="Close invite dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-xs text-[#6B7280]">
            Share this link or your @handle — connect without handing out your number.
          </p>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="flex-1 h-9.5 px-3.5 rounded-xl bg-[#F5F5F5] border border-[#EAEAEA] text-xs font-mono text-[#111111]"
            />
            <button
              onClick={() => void copyLink()}
              className="h-9.5 px-4 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>
    </Backdrop>
  );
}

export function NewChatModal() {
  const open = useChatStore((s) => s.newChatOpen);
  const setOpen = useChatStore((s) => s.setNewChatOpen);
  const profiles = useChatStore((s) => s.profiles);
  const authMode = useChatStore((s) => s.authMode);
  const searchUsers = useChatStore((s) => s.searchUsers);
  const me = useChatStore((s) => s.me);
  const createConversation = useChatStore((s) => s.createConversation);

  const [name, setName] = useState('');
  const [peerQuery, setPeerQuery] = useState('');
  const [type, setType] = useState<'group' | 'channel' | 'direct'>('direct');
  const [folderKey, setFolderKey] = useState('Channels');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [remotePeers, setRemotePeers] = useState<
    Array<{
      id: string;
      displayName: string;
      handle: string;
      roleTitle: string;
      avatarColor: string;
      avatarUrl?: string | null;
    }>
  >([]);
  const [loadingPeers, setLoadingPeers] = useState(false);

  useEffect(() => {
    if (!open || authMode !== 'new-user') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoadingPeers(true);
      void searchUsers(peerQuery.trim())
        .then((users) => {
          if (!cancelled) {
            setRemotePeers(
              users.map((u) => ({
                id: u.id,
                displayName: u.displayName,
                handle: u.handle,
                roleTitle: `@${u.handle}`,
                avatarColor: u.avatarColor || '#111111',
                avatarUrl: u.avatarUrl,
              })),
            );
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingPeers(false);
        });
    }, peerQuery.trim() ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, authMode, peerQuery, searchUsers]);

  if (!open) return null;
  const peers =
    authMode === 'new-user'
      ? remotePeers
      : profiles
          .filter((p) => p.id !== me?.id)
          .map((p) => ({
            id: p.id,
            displayName: p.displayName,
            handle: p.handle,
            roleTitle: `@${p.handle}`,
            avatarColor: p.avatarColor,
            avatarUrl: p.avatarUrl,
          }));

  const toggleMember = (id: string) => {
    if (type === 'direct') {
      setSelectedIds([id]);
      const p = peers.find((x) => x.id === id);
      if (p) setName(p.displayName);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <Backdrop onClose={() => setOpen(false)}>
      <div className="bg-white rounded-2xl border border-[#EAEAEA] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EDEDED] flex items-center justify-between">
          <h3 className="font-display font-semibold text-[15px] text-[#111111]">
            New message
          </h3>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-full text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111111] cursor-pointer"
            aria-label="Close new conversation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="p-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void createConversation({
              name: name.trim(),
              type,
              folderKey,
              memberIds: selectedIds,
            });
            setName('');
            setPeerQuery('');
            setSelectedIds([]);
          }}
        >
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F5F5F5] rounded-full">
            {(['direct', 'group', 'channel'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setSelectedIds([]);
                }}
                className={`py-1.5 rounded-full text-xs font-medium capitalize cursor-pointer transition-all ${
                  type === t
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-[#6B7280] hover:text-[#111111]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">
                {type === 'direct' ? 'Chat title' : 'Group / channel name'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={type === 'channel' ? '#design-ops' : '@handle'}
                className="w-full h-9.5 px-3.5 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/30 focus:bg-white text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">
                Category
              </label>
              <select
                value={folderKey}
                onChange={(e) => setFolderKey(e.target.value)}
                className="w-full h-9.5 px-2.5 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/30 focus:bg-white text-sm text-[#111111] focus:outline-none"
              >
                {['Channels', 'Marketing', 'Development', 'Support', 'Sales'].map(
                  (f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B7280] mb-1.5">
              Find people
            </label>
            {authMode === 'new-user' && (
              <input
                type="text"
                value={peerQuery}
                onChange={(e) => setPeerQuery(e.target.value)}
                placeholder="Search by @handle, name, email, or phone…"
                className="w-full h-9 px-3 mb-2 rounded-xl bg-[#F5F5F5] border border-transparent focus:border-[#111111]/30 focus:bg-white text-xs text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            )}
            <div className="space-y-0.5 max-h-44 overflow-y-auto thin-scroll">
              {loadingPeers ? (
                <div className="py-5 text-center text-[12px] text-[#9CA3AF]">
                  Searching…
                </div>
              ) : peers.length === 0 ? (
                <div className="py-5 text-center text-[12px] text-[#9CA3AF] rounded-xl bg-[#FAFAFA] border border-[#F0F0F0]">
                  No matching people found yet.
                </div>
              ) : (
                peers.map((p) => {
                  const selected = selectedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleMember(p.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#F3F4F6] text-[#111111]' : 'hover:bg-[#F8F8F8]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={p.displayName}
                          color={p.avatarColor}
                          src={p.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#111111] truncate">
                            {p.displayName}
                          </div>
                          <div className="text-[11px] font-mono text-[#6B7280] truncate">
                            {p.roleTitle}
                          </div>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 text-[#111111] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EDEDED]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-5 py-2 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-35 text-white text-xs font-medium cursor-pointer"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </Backdrop>
  );
}

export function ActiveCallModal() {
  const activeCall = useChatStore((s) => s.activeCall);
  const endCall = useChatStore((s) => s.endCall);
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!activeCall) {
      setElapsed(0);
      return;
    }
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [activeCall]);

  if (!activeCall) return null;

  return (
    <Backdrop onClose={endCall}>
      <div className="bg-[#111111] text-white rounded-3xl border border-white/10 shadow-2xl w-full max-w-sm p-8 flex flex-col items-center text-center">
        <div className="text-[11px] font-mono text-neutral-400 mb-5 uppercase tracking-wider tabular-nums">
          {activeCall.mode === 'video' ? 'Video call' : 'Voice call'} ·{' '}
          {formatDuration(elapsed)}
        </div>
        <Avatar
          name={activeCall.conversationName}
          color={activeCall.avatarColor}
          size="xl"
          isGroup
          className="ring-4 ring-white/15"
        />
        <h3 className="mt-4 font-display font-semibold text-lg">
          {activeCall.conversationName}
        </h3>
        <p className="text-xs text-neutral-400 mt-1">Connected</p>

        <div className="mt-8 flex items-center gap-3">
          <button
            onClick={() => setMuted((v) => !v)}
            className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              muted ? 'bg-white/20 text-[#F95738]' : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          {activeCall.mode === 'video' && (
            <button
              onClick={() => setCamOn((v) => !v)}
              className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                !camOn ? 'bg-white/20 text-[#F95738]' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
            >
              {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
          )}
          <button
            onClick={endCall}
            className="h-12 w-12 rounded-full bg-[#F95738] hover:bg-[#e0482b] text-white flex items-center justify-center cursor-pointer"
            aria-label="End call"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

export function MediaLightbox() {
  const att = useChatStore((s) => s.lightboxMedia);
  const setAtt = useChatStore((s) => s.setLightboxMedia);
  if (!att) return null;

  return (
    <Backdrop onClose={() => setAtt(null)}>
      <div className="relative max-w-3xl w-full bg-[#111111] rounded-2xl overflow-hidden shadow-2xl border border-white/10">
        <div className="px-4 py-3 flex items-center justify-between text-white border-b border-white/10">
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{att.fileName}</div>
            <div className="text-[11px] font-mono text-neutral-400">
              {att.dateLabel ?? 'Shared photo'}
            </div>
          </div>
          <button
            onClick={() => setAtt(null)}
            className="p-1.5 rounded-full text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close preview"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="bg-black flex items-center justify-center max-h-[75vh] overflow-hidden">
          <img
            src={att.url}
            alt={att.fileName}
            referrerPolicy="no-referrer"
            className="max-h-[75vh] w-auto object-contain"
          />
        </div>
      </div>
    </Backdrop>
  );
}
