import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useChatStore } from './store/useChatStore.ts';
import { usePreferencesStore } from './store/usePreferencesStore.ts';
import { NotionSidebar } from './components/NotionSidebar.tsx';
import { HomeWorkspace } from './components/HomeWorkspace.tsx';
import { ChatPane } from './components/ChatPane.tsx';
import { SecondaryViews } from './components/SecondaryViews.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { AuthHandleModal } from './components/AuthHandleModal.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import { ProfileViewModal } from './components/ProfileViewModal.tsx';
import { AtlineLogo } from './components/AtlineLogo.tsx';
import {
  ActiveCallModal,
  CreatePollModal,
  InviteModal,
  MediaLightbox,
  NewChatModal,
} from './components/Modals.tsx';

export default function App() {
  const restoreSession = useChatStore((s) => s.restoreSession);
  const disconnectSocket = useChatStore((s) => s.disconnectSocket);
  const bootstrapped = useChatStore((s) => s.bootstrapped);
  const authMode = useChatStore((s) => s.authMode);
  const authChecking = useChatStore((s) => s.authChecking);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const railTab = useChatStore((s) => s.railTab);
  const chatDrawerOpen = useChatStore((s) => s.chatDrawerOpen);
  const setSettingsOpen = useChatStore((s) => s.setSettingsOpen);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const mobileNavOpen = useChatStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useChatStore((s) => s.setMobileNavOpen);
  const toast = useChatStore((s) => s.toast);
  const dismissToast = useChatStore((s) => s.dismissToast);
  const reducedMotion = usePreferencesStore((s) => s.reducedMotion);
  const highContrastBorders = usePreferencesStore((s) => s.highContrastBorders);

  useEffect(() => {
    void restoreSession();
    return () => {
      disconnectSocket();
    };
  }, [restoreSession, disconnectSocket]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setRailTab('discover');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSettingsOpen, setRailTab]);

  if (authChecking) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-white text-[#111111]">
        <div className="flex items-center gap-2.5 text-sm text-[#6B7280]">
          <AtlineLogo className="h-7 w-7 animate-pulse" />
          <span className="font-display font-semibold text-[#111111]">Loading Atline…</span>
        </div>
      </div>
    );
  }

  if (authMode === 'login') {
    return (
      <>
        <LoginPage />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full shadow-xl text-xs font-medium flex items-center gap-2.5 z-[60] ${
              toast.kind === 'error' ? 'bg-rose-600 text-white' : 'bg-[#111111] text-white'
            }`}
          >
            <span>{toast.message}</span>
            <button
              onClick={dismissToast}
              className="opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  if (!bootstrapped) {
    return (
      <div className="h-screen w-screen flex bg-white text-[#111111]">
        <div className="w-[244px] bg-[#F8F8F8] border-r border-[#EDEDED] p-4 space-y-3 shrink-0 hidden sm:block">
          <div className="h-7 w-28 bg-[#EAEAEA] rounded-lg animate-pulse" />
          <div className="pt-3 space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-7 w-full bg-[#EFEFEF] rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-[#6B7280]">
            <AtlineLogo className="h-7 w-7 animate-pulse" />
            <span className="font-display font-semibold text-[#111111]">Loading Atline…</span>
          </div>
        </div>
      </div>
    );
  }

  const isHubView =
    railTab === 'home' ||
    railTab === 'discover' ||
    railTab === 'businesses' ||
    railTab === 'requests';

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex bg-white text-[#111111] ${
        reducedMotion ? 'reduced-motion' : ''
      } ${highContrastBorders ? 'high-contrast-hairlines' : ''}`}
    >
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-[#111111]/35 backdrop-blur-[1px] z-30 md:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <NotionSidebar />

      {railTab === 'chats' ? (
        <ChatPane />
      ) : isHubView ? (
        <>
          <HomeWorkspace />
          {chatDrawerOpen && activeConversationId && <ChatPane docked />}
        </>
      ) : (
        <>
          <SecondaryViews />
          {chatDrawerOpen && activeConversationId && <ChatPane docked />}
        </>
      )}

      <SettingsModal />
      <AuthHandleModal />
      <ProfileViewModal />
      <CreatePollModal />
      <InviteModal />
      <NewChatModal />
      <ActiveCallModal />
      <MediaLightbox />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full shadow-xl text-xs font-medium flex items-center gap-2.5 z-[60] ${
            toast.kind === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-[#111111] text-white'
          }`}
        >
          <span>{toast.message}</span>
          <button
            onClick={dismissToast}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
