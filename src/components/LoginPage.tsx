import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Camera,
  Check,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import {
  resizeImageToAvatarDataUrl,
  usePreferencesStore,
  type GenderOption,
} from '../store/usePreferencesStore.ts';
import { toHandle } from '../lib/handles.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { OAuthProviderId } from '../shared/types.ts';
import { AtlineLogo } from './AtlineLogo.tsx';
import { HandleAvailabilityHint } from './HandleAvailabilityHint.tsx';

const OAUTH_API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

const GENDER_OPTIONS: { value: GenderOption; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

type AuthTab = 'login' | 'signup';
type LoginMethod = 'passcode' | 'code';

export function LoginPage() {
  const me = useChatStore((s) => s.me);
  const savedAccounts = useChatStore((s) => s.savedAccounts);
  const completeLoginAsNewUser = useChatStore((s) => s.completeLoginAsNewUser);
  const loginWithPasscode = useChatStore((s) => s.loginWithPasscode);
  const requestLoginCode = useChatStore((s) => s.requestLoginCode);
  const verifyLoginCode = useChatStore((s) => s.verifyLoginCode);
  const enterGoogleSession = useChatStore((s) => s.enterGoogleSession);
  const enterDemoWorkspace = useChatStore((s) => s.enterDemoWorkspace);
  const restoreSession = useChatStore((s) => s.restoreSession);
  const showToast = useChatStore((s) => s.showToast);
  const setUserProfileExtra = usePreferencesStore((s) => s.setUserProfileExtra);

  const [tab, setTab] = useState<AuthTab>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('passcode');
  const [signupStep, setSignupStep] = useState<1 | 2>(1);

  // Log in state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPasscode, setLoginPasscode] = useState('');
  const [showLoginPasscode, setShowLoginPasscode] = useState(false);
  const [codeSent, setCodeSent] = useState<{
    channel: 'email' | 'phone';
    maskedTarget: string;
    demoCode: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Create account state
  const [accountType, setAccountType] = useState<'personal' | 'business'>('personal');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [signupPasscode, setSignupPasscode] = useState('');
  const [showSignupPasscode, setShowSignupPasscode] = useState(false);
  const [website, setWebsite] = useState('');
  const [bio, setBio] = useState('');
  const [gender, setGender] = useState<GenderOption>('');
  const [photoDraft, setPhotoDraft] = useState<string | undefined>(undefined);
  const [signupError, setSignupError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oauthConnecting, setOauthConnecting] = useState<OAuthProviderId | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const recentAccount = savedAccounts[0] ?? null;

  const previewHandle =
    tab === 'login' && loginIdentifier.trim()
      ? toHandle(loginIdentifier.split('@')[0] || recentAccount?.handle || 'you')
      : toHandle(handle || displayName || email.split('@')[0] || recentAccount?.handle || 'you');
  const previewName =
    tab === 'login'
      ? recentAccount?.displayName || 'Welcome back'
      : displayName.trim() || (accountType === 'business' ? 'Your Brand' : 'Your Name');
  const previewIsBusiness =
    tab === 'login' ? recentAccount?.accountType === 'business' : accountType === 'business';
  const previewPhone =
    tab === 'signup' ? phoneNumber.trim() : recentAccount?.phoneNumber?.trim() || '';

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

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await loginWithPasscode(loginIdentifier, loginPasscode);
      if (!res.ok) {
        setLoginError(res.error ?? 'Could not sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendCode = async () => {
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await requestLoginCode(loginIdentifier);
      if (!res.ok) {
        setCodeSent(null);
        setLoginError(res.error ?? 'Could not send login code.');
        return;
      }
      setCodeSent({
        channel: res.channel ?? 'email',
        maskedTarget: res.maskedTarget ?? loginIdentifier.trim(),
        demoCode: res.demoCode ?? '',
      });
      setOtpInput('');
      showToast(
        `Login code sent to your ${res.channel === 'phone' ? 'phone' : 'email'}`,
        'success',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await verifyLoginCode(loginIdentifier, otpInput);
      if (!res.ok) {
        setLoginError(res.error ?? 'Invalid code.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStepOneContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError('');
    if (!email.trim()) {
      setSignupError('Please enter your email address.');
      return;
    }
    const cleanHandle = toHandle(handle || displayName || email.split('@')[0] || '');
    if (cleanHandle.length < 3) {
      setSignupError('Choose a @handle with at least 3 letters or numbers.');
      return;
    }
    if (signupPasscode.trim().length < 4) {
      setSignupError('Choose a passcode of at least 4 characters.');
      return;
    }
    setHandle(cleanHandle);
    setSignupStep(2);
  };

  const handleCreateAccount = async (skipExtras = false) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || signupPasscode.trim().length < 4) {
      setSignupStep(1);
      setSignupError('Enter your email and a passcode of at least 4 characters.');
      return;
    }
    const cleanHandle = toHandle(handle || displayName || cleanEmail.split('@')[0] || 'member');
    const cleanName = displayName.trim() || cleanHandle;
    const cleanPhone = phoneNumber.trim();
    setSignupError('');
    setSubmitting(true);
    try {
      const result = await completeLoginAsNewUser({
        email: cleanEmail,
        handle: cleanHandle,
        displayName: cleanName,
        accountType,
        phoneNumber: cleanPhone || undefined,
        website: website.trim() || undefined,
        bio: skipExtras ? '' : bio.trim(),
        gender: skipExtras ? '' : accountType === 'personal' ? gender : '',
        avatarUrl: skipExtras ? undefined : photoDraft,
        passcode: signupPasscode.trim(),
        roleTitle:
          accountType === 'business'
            ? `Business · ${website.trim() || `@${cleanHandle}`}`
            : `@${cleanHandle}`,
      });
      if (!result.ok) {
        setSignupError(result.error ?? 'Could not create account.');
        if (
          result.error?.toLowerCase().includes('email') ||
          result.error?.toLowerCase().includes('handle')
        ) {
          setSignupStep(1);
        }
        return;
      }
      const userId = useChatStore.getState().me?.id ?? me?.id;
      if (userId) {
        setUserProfileExtra(userId, {
          photoDataUrl: skipExtras ? undefined : photoDraft,
          bio: skipExtras ? '' : bio.trim(),
          gender: skipExtras ? '' : accountType === 'personal' ? gender : '',
          phoneNumber: cleanPhone || undefined,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const stopOAuthPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    let expectedOrigin = window.location.origin;
    if (OAUTH_API_BASE) {
      try {
        expectedOrigin = new URL(OAUTH_API_BASE).origin;
      } catch {
        expectedOrigin = window.location.origin;
      }
    }
    const onMessage = (event: MessageEvent) => {
      // Strictly validate exact expected OAuth callback origin and active popup source
      if (event.origin !== expectedOrigin && event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        popupRef.current = null;
        setOauthConnecting(null);
        void restoreSession();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        popupRef.current = null;
        setOauthConnecting(null);
        showToast(event.data?.error || 'Social sign-in failed.', 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopOAuthPolling();
    };
  }, [restoreSession, showToast]);

  const handleSocialOAuth = async (provider: OAuthProviderId, preferredAccountType?: 'personal' | 'business') => {
    setOauthConnecting(provider);
    try {
      const qs = preferredAccountType ? `?accountType=${encodeURIComponent(preferredAccountType)}` : '';
      const resp = await fetch(`${OAUTH_API_BASE}/api/auth/oauth/${provider}/url${qs}`, {
        credentials: 'include',
      });
      const data = (await resp.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        setOauthConnecting(null);
        showToast(data.error || `${provider} sign-in is not configured yet.`, 'info');
        return;
      }

      // Open provider authorization URL directly in popup (never a container route)
      const popup = window.open(data.url, 'atline_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setOauthConnecting(null);
        showToast('Please allow popups for this site to continue with social sign-in.', 'error');
        return;
      }
      popupRef.current = popup;
      stopOAuthPolling();
      pollTimerRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopOAuthPolling();
        popupRef.current = null;
        setOauthConnecting(null);
        void restoreSession();
      }, 600);
    } catch {
      setOauthConnecting(null);
      showToast(`Could not start ${provider} sign-in.`, 'error');
    }
  };

  const handleGoogle = async () => {
    try {
      const cred = await signInWithGoogle();
      const token = await cred.user.getIdToken();
      const res = await enterGoogleSession(token);
      if (!res.ok) {
        showToast(res.error ?? 'Google sign-in failed.', 'error');
      }
    } catch {
      showToast('Google sign-in is unavailable here — use email, phone, or @handle above.', 'info');
    }
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLoginError('');
    setSignupError('');
    setCodeSent(null);
    setOtpInput('');
    if (next === 'signup') setSignupStep(1);
  };

  const switchLoginMethod = (next: LoginMethod) => {
    setLoginMethod(next);
    setLoginError('');
    if (next === 'passcode') {
      setCodeSent(null);
      setOtpInput('');
    }
  };

  const genderLabel =
    gender === 'male' ? 'Male' : gender === 'female' ? 'Female' : gender === 'other' ? 'Other' : '';

  return (
    <div className="min-h-screen lg:h-screen w-full bg-white text-[#111111] grid grid-cols-1 lg:grid-cols-2 lg:overflow-hidden">
      {/* Left Column: Clean Single-Viewport Auth */}
      <div className="flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-6 max-w-xl w-full mx-auto h-full">
        {/* Top Brand Row */}
        <div className="flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <AtlineLogo className="h-7 w-7" />
            <span className="font-display font-extrabold text-[17px] tracking-tight text-[#111111]">
              ATLINE
            </span>
          </div>
          <span className="text-[11.5px] font-medium text-[#6B7280] flex items-center gap-1.5 whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5 text-[#111111]" />
            Phone optional · Chat by @handle
          </span>
        </div>

        {/* Main Form Area */}
        <div className="py-5 my-auto">
          <h1 className="font-display font-extrabold text-[26px] sm:text-[32px] tracking-tight text-[#111111] leading-[1.12] [text-wrap:balance]">
            {tab === 'login' ? (
              <>
                Sign in to <span className="text-[#4F46E5]">Atline</span>
              </>
            ) : signupStep === 1 ? (
              <>
                Create your <span className="text-[#4F46E5]">Atline</span> account
              </>
            ) : (
              <>
                Make it <span className="text-[#4F46E5]">yours</span>
              </>
            )}
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1.5 leading-relaxed max-w-md">
            {tab === 'login'
              ? 'Use @username, email, or phone with your passcode — or request a login code via email or phone.'
              : signupStep === 1
                ? 'Chat with anyone by @handle. Adding a phone number is optional — just like Snapchat.'
                : 'Add a photo, short bio, or details so people recognize you. You can skip this for now.'}
          </p>

          {/* Log in / Create account Switch */}
          <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F4F6]">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`py-2 rounded-lg text-[12.5px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-white text-[#111111] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#111111]'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => switchTab('signup')}
              className={`py-2 rounded-lg text-[12.5px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                tab === 'signup'
                  ? 'bg-white text-[#111111] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#111111]'
              }`}
            >
              Create account
            </button>
          </div>

          {/* ───── TAB 1: EXISTING USER LOG IN ───── */}
          {tab === 'login' && (
            <div className="mt-4 space-y-3">
              {recentAccount && !loginIdentifier && (
                <button
                  type="button"
                  onClick={() => {
                    setLoginIdentifier(`@${recentAccount.handle}`);
                    setLoginMethod('passcode');
                    setLoginError('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-[#F3F4F6] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-7 w-7 rounded-full bg-[#111111] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                      {recentAccount.displayName[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0 text-[12px] text-[#4B5563] truncate">
                      Use <strong className="text-[#111111]">@{recentAccount.handle}</strong>
                      <span className="text-[#9CA3AF]"> · {recentAccount.email}</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[#6B7280] shrink-0">Fill</span>
                </button>
              )}

              {/* Method Toggle: Passcode vs Login code */}
              <div className="flex items-center gap-4 border-b border-[#EDEDED]">
                <button
                  type="button"
                  onClick={() => switchLoginMethod('passcode')}
                  className={`pb-2 text-[12.5px] font-semibold inline-flex items-center gap-1.5 border-b-2 -mb-px cursor-pointer transition-colors ${
                    loginMethod === 'passcode'
                      ? 'border-[#111111] text-[#111111]'
                      : 'border-transparent text-[#9CA3AF] hover:text-[#6B7280]'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Passcode
                </button>
                <button
                  type="button"
                  onClick={() => switchLoginMethod('code')}
                  className={`pb-2 text-[12.5px] font-semibold inline-flex items-center gap-1.5 border-b-2 -mb-px cursor-pointer transition-colors ${
                    loginMethod === 'code'
                      ? 'border-[#111111] text-[#111111]'
                      : 'border-transparent text-[#9CA3AF] hover:text-[#6B7280]'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Login code
                </button>
              </div>

              {loginMethod === 'passcode' ? (
                <form onSubmit={(e) => void handlePasscodeLogin(e)} className="space-y-3">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                      @username, email, or phone number
                    </label>
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => {
                        setLoginIdentifier(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="@alex.m, you@domain.com, or +1 555…"
                      className="w-full h-10 px-3.5 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13.5px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11.5px] font-medium text-[#6B7280]">Passcode</label>
                      <button
                        type="button"
                        onClick={() => switchLoginMethod('code')}
                        className="text-[11px] font-medium text-[#6B7280] hover:text-[#111111] cursor-pointer"
                      >
                        Use login code instead
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showLoginPasscode ? 'text' : 'password'}
                        required
                        value={loginPasscode}
                        onChange={(e) => {
                          setLoginPasscode(e.target.value);
                          if (loginError) setLoginError('');
                        }}
                        placeholder="Enter your passcode"
                        className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13.5px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPasscode((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111111] cursor-pointer"
                        aria-label={showLoginPasscode ? 'Hide passcode' : 'Show passcode'}
                      >
                        {showLoginPasscode ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div className="text-[12px] text-rose-600 flex flex-wrap items-center gap-1.5">
                      <span>{loginError}</span>
                      {loginError.includes('Create a new account') && (
                        <button
                          type="button"
                          onClick={() => switchTab('signup')}
                          className="font-semibold text-[#111111] underline underline-offset-2 cursor-pointer"
                        >
                          Create account
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-10.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>{submitting ? 'Signing in…' : 'Log in'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleVerifyCode(e)} className="space-y-3">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                      Email address or phone number
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => {
                          setLoginIdentifier(e.target.value);
                          if (loginError) setLoginError('');
                          if (codeSent) setCodeSent(null);
                        }}
                        placeholder="you@domain.com or +1 555 019 2834"
                        className="flex-1 min-w-0 h-10 px-3.5 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13.5px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSendCode()}
                        className="h-10 px-4 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-50 text-[#111111] text-[12.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        {codeSent ? 'Resend' : 'Send code'}
                      </button>
                    </div>
                  </div>

                  {codeSent && (
                    <>
                      <div className="rounded-xl bg-[#F8F8F8] border border-[#EDEDED] px-3 py-2 text-[11.5px] text-[#4B5563] leading-snug">
                        Code sent to <strong>{codeSent.maskedTarget}</strong> (5 min expiry).{' '}
                        <span className="text-[#9CA3AF]">
                          Local demo code: <strong className="font-mono text-[#111111] tabular-nums">{codeSent.demoCode}</strong>
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                          6-digit login code
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={otpInput}
                          onChange={(e) => {
                            setOtpInput(e.target.value.replace(/\D+/g, ''));
                            if (loginError) setLoginError('');
                          }}
                          placeholder="000000"
                          className="w-full h-10 px-3.5 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[15px] font-mono tracking-[0.28em] text-[#111111] placeholder:text-[#D1D5DB] placeholder:tracking-[0.2em] focus:outline-none tabular-nums"
                        />
                      </div>
                    </>
                  )}

                  {loginError && <p className="text-[12px] text-rose-600">{loginError}</p>}

                  {codeSent ? (
                    <button
                      type="submit"
                      disabled={submitting || otpInput.length < 6}
                      className="w-full h-10.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>{submitting ? 'Verifying…' : 'Verify & log in'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSendCode()}
                      className="w-full h-10.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>{submitting ? 'Sending…' : 'Send login code'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </form>
              )}

              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-2 text-[10.5px] text-[#9CA3AF]">
                  <span className="h-px bg-[#EDEDED] flex-1" />
                  <span>or continue with</span>
                  <span className="h-px bg-[#EDEDED] flex-1" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGoogle()}
                    className="h-9 rounded-full border border-[#E5E7EB] hover:bg-[#F8F8F8] text-[12px] font-medium text-[#111111] cursor-pointer transition-colors"
                  >
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={oauthConnecting === 'github'}
                    onClick={() => void handleSocialOAuth('github', 'personal')}
                    className="h-9 rounded-full border border-[#E5E7EB] hover:bg-[#F8F8F8] disabled:opacity-50 text-[12px] font-medium text-[#111111] cursor-pointer transition-colors"
                  >
                    {oauthConnecting === 'github' ? 'Opening…' : 'GitHub'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ───── TAB 2, STEP 1: CREATE ACCOUNT BASICS ───── */}
          {tab === 'signup' && signupStep === 1 && (
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11.5px] text-[#6B7280]">
                <span>Step 1 of 2 · Account details</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountType('personal')}
                    className={`inline-flex items-center gap-1 text-[11.5px] font-medium cursor-pointer transition-colors ${
                      accountType === 'personal'
                        ? 'text-[#111111] underline underline-offset-4'
                        : 'text-[#9CA3AF] hover:text-[#6B7280]'
                    }`}
                  >
                    <User className="h-3 w-3" />
                    Personal
                  </button>
                  <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                  <button
                    type="button"
                    onClick={() => setAccountType('business')}
                    className={`inline-flex items-center gap-1 text-[11.5px] font-medium cursor-pointer transition-colors ${
                      accountType === 'business'
                        ? 'text-[#111111] underline underline-offset-4'
                        : 'text-[#9CA3AF] hover:text-[#6B7280]'
                    }`}
                  >
                    <Building2 className="h-3 w-3" />
                    Business
                  </button>
                </div>
              </div>

              <form onSubmit={handleStepOneContinue} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                      Email address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (signupError) setSignupError('');
                      }}
                      placeholder="you@domain.com"
                      className="w-full h-9.5 px-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                      Phone <span className="text-[#9CA3AF] font-normal">(optional)</span>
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
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                      Choose @handle
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] text-[13px]">
                        @
                      </span>
                      <input
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value.replace(/\s+/g, ''))}
                        placeholder="alex.m"
                        className="w-full h-9.5 pl-7 pr-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] font-mono text-[#111111] focus:outline-none"
                      />
                    </div>
                    <HandleAvailabilityHint
                      value={handle}
                      onSelectSuggestion={(sug) => setHandle(sug)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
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
                  <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                    Create passcode <span className="text-[#9CA3AF] font-normal">(for @handle, email, or phone login)</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showSignupPasscode ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={signupPasscode}
                      onChange={(e) => {
                        setSignupPasscode(e.target.value);
                        if (signupError) setSignupError('');
                      }}
                      placeholder="At least 4 characters"
                      className="w-full h-9.5 pl-3.5 pr-10 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPasscode((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111111] cursor-pointer"
                      aria-label={showSignupPasscode ? 'Hide passcode' : 'Show passcode'}
                    >
                      {showSignupPasscode ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {signupError && <p className="text-[12px] text-rose-600">{signupError}</p>}

                <button
                  type="submit"
                  className="w-full h-10 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGoogle()}
                    className="h-9 rounded-full border border-[#E5E7EB] hover:bg-[#F8F8F8] text-[12px] font-medium text-[#111111] cursor-pointer transition-colors"
                  >
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={oauthConnecting === 'github'}
                    onClick={() => void handleSocialOAuth('github', accountType)}
                    className="h-9 rounded-full border border-[#E5E7EB] hover:bg-[#F8F8F8] disabled:opacity-50 text-[12px] font-medium text-[#111111] cursor-pointer transition-colors"
                  >
                    {oauthConnecting === 'github' ? 'Opening…' : 'GitHub'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ───── TAB 2, STEP 2: OPTIONAL PROFILE DETAILS ───── */}
          {tab === 'signup' && signupStep === 2 && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-[11.5px] text-[#6B7280]">
                <span>Step 2 of 2 · Profile (optional)</span>
                <button
                  type="button"
                  onClick={() => setSignupStep(1)}
                  className="inline-flex items-center gap-1 font-medium text-[#111111] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Back
                </button>
              </div>

              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#F8F8F8] border border-[#EDEDED]">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="relative h-11 w-11 rounded-full overflow-hidden shrink-0 bg-[#111111] text-white flex items-center justify-center cursor-pointer group"
                  aria-label="Upload profile photo"
                >
                  {photoDraft ? (
                    <img src={photoDraft} alt="Preview" className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display font-bold text-sm">
                      {previewName[0]?.toUpperCase()}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Camera className="h-3.5 w-3.5 text-white" />
                  </span>
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-medium text-[#111111]">Profile photo</div>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#111111] cursor-pointer"
                    >
                      {photoDraft ? 'Change' : 'Upload'}
                    </button>
                    {photoDraft && (
                      <button
                        type="button"
                        onClick={() => setPhotoDraft(undefined)}
                        className="p-0.5 text-[#9CA3AF] hover:text-rose-600 cursor-pointer"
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
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11.5px] font-medium text-[#6B7280]">Bio</label>
                  <span className="text-[10.5px] font-mono text-[#9CA3AF] tabular-nums">
                    {bio.length}/140
                  </span>
                </div>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={140}
                  placeholder={
                    accountType === 'business'
                      ? 'What does your business offer?'
                      : 'Tell people what you do…'
                  }
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>

              {accountType === 'personal' ? (
                <div>
                  <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                    Gender
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {GENDER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGender(gender === opt.value ? '' : opt.value)}
                        className={`h-9 rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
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
                  <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
                    Website
                  </label>
                  <div className="relative">
                    <Globe className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://yourbrand.com"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E5E7EB] focus:border-[#111111] text-[13px] text-[#111111] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {signupError && <p className="text-[12px] text-rose-600">{signupError}</p>}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreateAccount(false)}
                className="w-full h-10.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>{submitting ? 'Creating account…' : 'Create account'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="text-center">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCreateAccount(true)}
                  className="text-[12px] font-medium text-[#6B7280] hover:text-[#111111] cursor-pointer"
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Quiet Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7280] pt-3.5 border-t border-[#F3F4F6] shrink-0">
          <span>
            {tab === 'login' ? 'New to Atline?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => switchTab(tab === 'login' ? 'signup' : 'login')}
              className="font-medium text-[#111111] hover:underline cursor-pointer"
            >
              {tab === 'login' ? 'Create account' : 'Log in'}
            </button>
          </span>
          <button
            type="button"
            onClick={enterDemoWorkspace}
            className="font-medium text-[#111111] underline underline-offset-2 decoration-[#D1D5DB] hover:decoration-[#111111] cursor-pointer"
          >
            Explore demo workspace
          </button>
        </div>
      </div>

      {/* Right Column: Live DM Profile Preview */}
      <div className="hidden lg:flex bg-[#F8F8F8] border-l border-[#EDEDED] flex-col items-center justify-center p-10 relative overflow-hidden">
        <div className="w-full max-w-[340px] bg-white rounded-3xl border border-[#EAEAEA] shadow-[0_20px_50px_rgba(17,17,17,0.06)] p-6">
          <div className="flex flex-col items-center text-center pb-5 border-b border-[#F3F4F6]">
            {photoDraft && tab === 'signup' ? (
              <img
                src={photoDraft}
                alt={previewName}
                className="h-16 w-16 rounded-full object-cover ring-2 ring-[#EDEDED]"
              />
            ) : (
              <div className="h-16 w-16 rounded-full bg-[#111111] text-white font-display font-bold text-xl flex items-center justify-center">
                {previewName[0]?.toUpperCase()}
              </div>
            )}
            <div className="mt-3 flex items-center gap-1.5 font-display font-bold text-[16px] text-[#111111]">
              <span>{previewName}</span>
              {previewIsBusiness && <BadgeCheck className="h-4.5 w-4.5 text-[#3B82F6]" />}
            </div>
            <div className="text-[12px] font-mono text-[#6B7280] mt-0.5">
              @{previewHandle}
              {tab === 'signup' && accountType === 'personal' && genderLabel ? ` · ${genderLabel}` : ''}
            </div>
            {previewPhone && (
              <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono tabular-nums">
                Phone linked · optional
              </div>
            )}
            <p className="text-[12px] text-[#4B5563] mt-2 leading-relaxed line-clamp-2 max-w-[260px]">
              {tab === 'signup' && bio.trim()
                ? bio.trim()
                : previewIsBusiness
                  ? 'Verified Business Account — reach customers directly via @handle.'
                  : 'Message by @handle — connect with friends by username or phone, like Snapchat.'}
            </p>
          </div>

          <div className="pt-5 space-y-2.5 text-[12px]">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-[#4F46E5] text-white font-semibold flex items-center justify-center text-[10px]">
                V
              </span>
              <span className="px-3.5 py-2 rounded-full bg-[#F1F2F6] text-[#111111]">
                Welcome to Atline!
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-[#4F46E5] text-white font-semibold flex items-center justify-center text-[10px]">
                V
              </span>
              <span className="px-3.5 py-2 rounded-full bg-[#F1F2F6] text-[#111111]">
                Find me by @handle or phone.
              </span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <span className="px-3.5 py-2 rounded-full bg-[#3B82F6] text-white">
                @{previewHandle}
              </span>
              {photoDraft && tab === 'signup' ? (
                <img src={photoDraft} alt="" className="h-6 w-6 rounded-full object-cover" />
              ) : (
                <span className="h-6 w-6 rounded-full bg-[#111111] text-white font-semibold flex items-center justify-center text-[10px]">
                  {previewName[0]?.toUpperCase()}
                </span>
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F3F4F6] flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#6B7280]">
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-emerald-600" />
              @handle messaging
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-emerald-600" />
              Optional phone connect
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
