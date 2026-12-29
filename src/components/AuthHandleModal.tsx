import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Camera,
  Check,
  Globe,
  Phone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import {
  resizeImageToAvatarDataUrl,
  usePreferencesStore,
  type GenderOption,
} from '../store/usePreferencesStore.ts';
import { getProfileHandle, toHandle } from '../lib/handles.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import { AtlineLogo } from './AtlineLogo.tsx';
import { HandleAvailabilityHint } from './HandleAvailabilityHint.tsx';

const GENDER_OPTIONS: { value: GenderOption; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

export function AuthHandleModal() {
  const open = useChatStore((s) => s.authModalOpen);
  const setOpen = useChatStore((s) => s.setAuthModalOpen);
  const me = useChatStore((s) => s.me);
  const updateProfile = useChatStore((s) => s.updateProfile);
  const enterGoogleSession = useChatStore((s) => s.enterGoogleSession);
  const showToast = useChatStore((s) => s.showToast);

  const setUserProfileExtra = usePreferencesStore((s) => s.setUserProfileExtra);

  const [accountType, setAccountType] = useState<'personal' | 'business'>('personal');
  const [email, setEmail] = useState(me?.email ?? '');
  const [handle, setHandle] = useState(me ? getProfileHandle(me) : '');
  const [displayName, setDisplayName] = useState(me?.displayName ?? '');
  const [website, setWebsite] = useState(me?.website ?? '');
  const [phoneNumber, setPhoneNumber] = useState(me?.phoneNumber ?? '');
  const [bio, setBio] = useState(me?.bio ?? '');
  const [gender, setGender] = useState<GenderOption>((me?.gender as GenderOption) ?? '');
  const [photoDraft, setPhotoDraft] = useState<string | undefined>(me?.avatarUrl ?? undefined);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && me) {
      setError('');
      setEmail(me.email ?? '');
      setHandle(getProfileHandle(me));
      setDisplayName(me.displayName ?? '');
      setPhoneNumber(me.phoneNumber ?? '');
      setBio(me.bio ?? '');
      setGender((me.gender as GenderOption) ?? '');
      setWebsite(me.website ?? '');
      setPhotoDraft(me.avatarUrl ?? undefined);
      setAccountType(me.accountType === 'business' ? 'business' : 'personal');
    }
  }, [open, me]);

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      setPhotoDraft(dataUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load image.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanHandle = toHandle(handle);
    if (cleanHandle.length < 3) {
      setError('Handle must be at least 3 letters or numbers.');
      return;
    }
    const cleanName = displayName.trim() || cleanHandle;
    setSaving(true);
    const result = await updateProfile({
      displayName: cleanName,
      handle: cleanHandle,
      email: email.trim().toLowerCase(),
      phoneNumber: phoneNumber.trim() || null,
      bio: bio.trim(),
      gender: accountType === 'personal' ? gender : '',
      accountType,
      website: accountType === 'business' ? website.trim() : '',
      avatarUrl: photoDraft ?? null,
      roleTitle:
        accountType === 'business'
          ? `Business · ${website.trim() || `@${cleanHandle}`}`
          : `@${cleanHandle}`,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? 'Could not save profile.');
      return;
    }
    if (me) {
      setUserProfileExtra(me.id, {
        photoDataUrl: photoDraft,
        bio: bio.trim(),
        gender: accountType === 'personal' ? gender : '',
        phoneNumber: phoneNumber.trim() || undefined,
      });
    }
    setOpen(false);
    showToast(`Profile updated as @${cleanHandle}`, 'success');
  };

  const handleGoogle = async () => {
    try {
      const cred = await signInWithGoogle();
      const token = await cred.user.getIdToken();
      const res = await enterGoogleSession(token);
      if (res.ok) setOpen(false);
    } catch {
      showToast('Google sign-in popup was closed or unavailable.', 'info');
    }
  };

  const genderLabel =
    gender === 'male' ? 'Male' : gender === 'female' ? 'Female' : gender === 'other' ? 'Other' : '';

  return (
    <div
      className="fixed inset-0 bg-[#111111]/45 backdrop-blur-[3px] flex items-center justify-center p-4 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="bg-white rounded-3xl border border-[#EAEAEA] shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2 relative">
        <button
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 h-8 w-8 rounded-full bg-white/90 hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer z-10"
          aria-label="Close onboarding"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Profile & @Handle Setup (NO phone number) */}
        <div className="p-6 sm:p-7 flex flex-col justify-between bg-white relative">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <AtlineLogo className="h-6 w-6" />
              <span className="text-[11.5px] font-medium text-[#6B7280]">
                Atline · Phone optional
              </span>
            </div>

            <h2 className="font-display font-bold text-[21px] tracking-tight text-[#111111] leading-tight">
              Set up your <span className="text-[#4F46E5]">@handle</span> profile
            </h2>

            {/* Personal vs Business Toggle */}
            <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F4F6]">
              <button
                type="button"
                onClick={() => setAccountType('personal')}
                className={`py-1.5 rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  accountType === 'personal'
                    ? 'bg-white text-[#111111] shadow-sm'
                    : 'text-[#6B7280]'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Personal
              </button>
              <button
                type="button"
                onClick={() => setAccountType('business')}
                className={`py-1.5 rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  accountType === 'business'
                    ? 'bg-white text-[#111111] shadow-sm'
                    : 'text-[#6B7280]'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                Business
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
              {/* Profile Picture Upload */}
              <div className="flex items-center gap-3.5 p-2.5 rounded-2xl bg-[#F8F8F8] border border-[#EDEDED]">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="relative h-12 w-12 rounded-full overflow-hidden shrink-0 bg-[#111111] text-white flex items-center justify-center cursor-pointer group"
                  aria-label="Upload profile photo"
                >
                  {photoDraft ? (
                    <img src={photoDraft} alt="Profile preview" className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display font-bold text-sm">
                      {(displayName || handle || 'A')[0]?.toUpperCase()}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Camera className="h-4 w-4 text-white" />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium text-[#111111]">Profile photo</div>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-[11.5px] font-medium px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#111111] cursor-pointer"
                    >
                      {photoDraft ? 'Change photo' : 'Upload photo'}
                    </button>
                    {photoDraft && (
                      <button
                        type="button"
                        onClick={() => setPhotoDraft(undefined)}
                        className="p-1 text-[#9CA3AF] hover:text-rose-600 cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoChange(e)}
                  className="hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full h-9.5 px-3.5 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                  Phone number <span className="text-[#9CA3AF] font-normal">(optional · find friends)</span>
                </label>
                <div className="relative">
                  <Phone className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 555 019 2834"
                    className="w-full h-9.5 pl-8.5 pr-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Public @handle
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] text-[13px]">@</span>
                    <input
                      type="text"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value.replace(/\s+/g, ''))}
                      placeholder="yourname"
                      className="w-full h-9.5 pl-7 pr-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] font-mono text-[#111111] focus:outline-none"
                    />
                  </div>
                  <HandleAvailabilityHint
                    value={handle}
                    currentHandle={me ? getProfileHandle(me) : undefined}
                    onSelectSuggestion={(sug) => setHandle(sug)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    {accountType === 'business' ? 'Business name' : 'Display name'}
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={accountType === 'business' ? 'ViDesigns' : 'Alex Morgan'}
                    className="w-full h-9.5 px-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-[#6B7280]">Bio</label>
                  <span className="text-[10.5px] font-mono text-[#9CA3AF]">{bio.length}/140</span>
                </div>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={140}
                  rows={2}
                  placeholder={
                    accountType === 'business'
                      ? 'What does your business offer?'
                      : 'Write a short bio so people know who you are…'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none resize-none"
                />
              </div>

              {accountType === 'personal' ? (
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Gender
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {GENDER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGender(gender === opt.value ? '' : opt.value)}
                        className={`h-8.5 rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                          gender === opt.value
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F8F8F8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Website (optional)
                  </label>
                  <div className="relative">
                    <Globe className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://yourbusiness.com"
                      className="w-full h-9.5 pl-8 pr-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {error && <p className="text-[12px] text-rose-600">{error}</p>}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-10 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-[13px] font-semibold cursor-pointer transition-colors"
              >
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => void handleGoogle()}
              className="mt-2.5 w-full h-9 rounded-full border border-[#E5E7EB] hover:bg-[#F9FAFB] text-[12px] font-medium text-[#111111] cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        </div>

        {/* Right: Live Profile & Chat Preview Card */}
        <div className="hidden md:flex bg-[#F8F8F8] p-6 flex-col items-center justify-center border-l border-[#EFEFEF]">
          <div className="w-full max-w-[290px] bg-white rounded-2xl border border-[#ECEEF2] shadow-[0_8px_28px_rgba(17,17,17,0.06)] p-5">
            <div className="flex flex-col items-center text-center pb-4 border-b border-[#F3F4F6]">
              {photoDraft ? (
                <img
                  src={photoDraft}
                  alt={displayName || 'Profile preview'}
                  className="h-14 w-14 rounded-full object-cover ring-2 ring-[#EDEDED]"
                />
              ) : (
                <div className="h-14 w-14 rounded-full bg-[#111111] text-white font-display font-bold text-lg flex items-center justify-center">
                  {(displayName || handle || 'A')[0]?.toUpperCase()}
                </div>
              )}
              <div className="mt-2.5 flex items-center gap-1 font-display font-bold text-[15px] text-[#111111]">
                <span>{displayName || 'Your Name'}</span>
                {accountType === 'business' && <BadgeCheck className="h-4 w-4 text-[#3B82F6]" />}
              </div>
              <div className="text-[11.5px] font-mono text-[#6B7280]">
                @{toHandle(handle || 'yourname')}
                {accountType === 'personal' && genderLabel ? ` · ${genderLabel}` : ''}
              </div>
              {bio.trim() ? (
                <p className="text-[11.5px] text-[#4B5563] mt-1.5 leading-snug line-clamp-3">
                  {bio.trim()}
                </p>
              ) : (
                <p className="text-[11px] text-[#9CA3AF] mt-1.5 italic">
                  Your bio will appear here
                </p>
              )}
            </div>

            <div className="pt-4 space-y-2 text-[11.5px]">
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded-full bg-[#F3F4F6] text-[#111111] font-semibold flex items-center justify-center text-[9px]">A</span>
                <span className="px-3 py-1.5 rounded-full bg-[#F1F2F6] text-[#111111]">Hey! Found your @handle.</span>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <span className="px-3 py-1.5 rounded-full bg-[#3B82F6] text-white">Find me by @handle or phone!</span>
                {photoDraft ? (
                  <img src={photoDraft} alt="" className="h-5 w-5 rounded-full object-cover" />
                ) : (
                  <span className="h-5 w-5 rounded-full bg-[#111111] text-white font-semibold flex items-center justify-center text-[9px]">
                    {(displayName || 'Y')[0]?.toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#F3F4F6] flex items-center justify-center gap-1.5 text-[10.5px] text-[#6B7280]">
              <Check className="h-3 w-3 text-emerald-600" />
              <span>Authenticated handle profile</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
