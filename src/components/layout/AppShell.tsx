import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, MessageSquareDashed, ShieldAlert, X } from 'lucide-react';
import type { ChatMessage } from '../../types';
import { useChat } from '../../store/chatStore';
import { PRIVACY_CONFIG } from '../../utils/privacyConfig';
import { interpolate, useI18n } from '../../i18n';
import { useMediaUpload } from '../../hooks/useMediaUpload';
import { Sidebar } from './Sidebar';
import { ChatHeader } from '../chat/ChatHeader';
import { RoomSearchBar } from '../chat/RoomSearchBar';
import { ConnectionBanner } from '../chat/ConnectionBanner';
import { Timeline } from '../chat/Timeline';
import { TypingIndicator } from '../chat/TypingIndicator';
import { Composer } from '../chat/Composer';
import { DropOverlay } from '../chat/DropOverlay';
import { OfflineIndicator } from '../common/OfflineIndicator';
import { PrivacyProtectionLayer } from '../common/PrivacyProtectionLayer';

const MediaLightbox = lazy(() =>
  import('../modals/MediaLightbox').then((m) => ({ default: m.MediaLightbox })),
);
const RoomInspector = lazy(() =>
  import('../modals/RoomInspector').then((m) => ({ default: m.RoomInspector })),
);
const JoinCreateRoomModal = lazy(() =>
  import('../modals/JoinCreateRoomModal').then((m) => ({ default: m.JoinCreateRoomModal })),
);
const ProfileSettingsModal = lazy(() =>
  import('../modals/ProfileSettingsModal').then((m) => ({ default: m.ProfileSettingsModal })),
);
const InviteUserModal = lazy(() =>
  import('../modals/InviteUserModal').then((m) => ({ default: m.InviteUserModal })),
);

export const AppShell: React.FC = () => {
  const {
    session,
    rooms,
    activeRoomId,
    personalNotesRoomId,
    lightboxItem,
    sasVerifications,
    selectRoom,
    setReplyToMessage,
    setEditingMessage,
    redactMessage,
    toggleReaction,
    retryMessage,
    removeFailedMessage,
    loadEarlierHistory,
    toasts,
    pushToast,
    dismissToast,
  } = useChat();
  const { t } = useI18n();

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'general' | 'security'>('general');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHighlightId, setSearchHighlightId] = useState<string | null>(null);
  const [privacyBlurred, setPrivacyBlurred] = useState(false);

  const activeRoom = activeRoomId ? rooms[activeRoomId] : undefined;
  const isPersonalNotes = Boolean(
    activeRoom && personalNotesRoomId && activeRoom.roomId === personalNotesRoomId,
  );

  const pendingIncomingSas = sasVerifications.find(
    (v) => v.phase !== 'done' && v.phase !== 'cancelled',
  );

  // Close room search when switching rooms
  useEffect(() => {
    setSearchOpen(false);
    setSearchHighlightId(null);
  }, [activeRoomId]);

  // Ctrl/Cmd + F opens in-room search when a room is active
  useEffect(() => {
    if (!activeRoomId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRoomId]);

  const handleUploadError = useCallback(
    (msg: string) => {
      pushToast('warning', msg);
    },
    [pushToast],
  );

  const {
    attachments,
    isDragging,
    addFiles,
    removeAttachment,
    clearAttachments,
    handlePaste,
    dragHandlers,
  } = useMediaUpload({
    onError: handleUploadError,
  });

  const handleOpenRoomModal = useCallback(() => setRoomModalOpen(true), []);
  const handleCloseRoomModal = useCallback(() => setRoomModalOpen(false), []);
  const handleOpenProfileModal = useCallback(() => {
    setProfileModalTab('general');
    setProfileModalOpen(true);
  }, []);
  const handleOpenSecurityModal = useCallback(() => {
    setProfileModalTab('security');
    setProfileModalOpen(true);
  }, []);
  const handleCloseProfileModal = useCallback(() => setProfileModalOpen(false), []);
  const handleOpenInviteModal = useCallback(() => setInviteModalOpen(true), []);
  const handleCloseInviteModal = useCallback(() => setInviteModalOpen(false), []);
  const handleToggleInspector = useCallback(() => setInspectorOpen((v) => !v), []);
  const handleCloseInspector = useCallback(() => setInspectorOpen(false), []);
  const handleToggleSearch = useCallback(() => {
    setSearchOpen((prev) => {
      if (prev) setSearchHighlightId(null);
      return !prev;
    });
  }, []);
  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchHighlightId(null);
  }, []);

  const handleBackMobile = useCallback(() => {
    setInspectorOpen(false);
    selectRoom(null);
  }, [selectRoom]);

  const handleEditMessage = useCallback(
    (msg: ChatMessage) => {
      setEditingMessage(msg);
    },
    [setEditingMessage],
  );

  const handleRedactMessage = useCallback(
    (msg: ChatMessage) => {
      if (!activeRoomId) return;
      void redactMessage(activeRoomId, msg.id);
    },
    [activeRoomId, redactMessage],
  );

  const handleToggleReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (!activeRoomId) return;
      void toggleReaction(activeRoomId, messageId, emoji);
    },
    [activeRoomId, toggleReaction],
  );

  const handleRetryMessage = useCallback(
    (messageId: string) => {
      if (!activeRoomId) return;
      void retryMessage(activeRoomId, messageId);
    },
    [activeRoomId, retryMessage],
  );

  const handleRemoveFailedMessage = useCallback(
    (messageId: string) => {
      if (!activeRoomId) return;
      removeFailedMessage(activeRoomId, messageId);
    },
    [activeRoomId, removeFailedMessage],
  );

  const handleLoadEarlier = useCallback(() => {
    if (!activeRoomId) return;
    void loadEarlierHistory(activeRoomId);
  }, [activeRoomId, loadEarlierHistory]);

  const handleAddFiles = useCallback(
    (files: FileList | File[]) => {
      void addFiles(files);
    },
    [addFiles],
  );

  if (!session) return null;

  return (
    <div
      className={`h-dvh w-full overflow-hidden flex bg-[#F6F7F9] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 transition-[filter,transform] duration-150 ${
        privacyBlurred ? 'blur-[14px] scale-[1.008] select-none pointer-events-none' : ''
      }`}
    >
      {/* Left Room Sidebar — full width on mobile when no room selected, fixed width on desktop */}
      <div
        className={`${
          activeRoom ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-[300px] xl:w-[320px] shrink-0 h-full`}
      >
        <Sidebar
          onOpenRoomModal={handleOpenRoomModal}
          onOpenProfileModal={handleOpenProfileModal}
        />
      </div>

      {/* Main Conversation Pane */}
      <main
        className={`${
          activeRoom ? 'flex' : 'hidden lg:flex'
        } relative flex-1 min-w-0 h-full flex-col bg-[#F6F7F9] dark:bg-[#0B0F14]`}
        {...(activeRoom ? dragHandlers : {})}
      >
        <ConnectionBanner />

        {/* Live SAS Cross-Device Verification Banner */}
        {pendingIncomingSas && !profileModalOpen && (
          <div className="px-4 lg:px-6 py-2 bg-teal-600 text-white text-xs flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate font-medium">
                {interpolate(t.chat.incomingSasBanner, {
                  device: pendingIncomingSas.otherDeviceId || pendingIncomingSas.flowId.slice(0, 8),
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenSecurityModal}
              className="h-7 px-3 rounded-lg bg-white/20 hover:bg-white/30 text-white font-semibold whitespace-nowrap transition-colors shrink-0"
            >
              {t.chat.openSecurityPanel}
            </button>
          </div>
        )}

        {activeRoom ? (
          <>
            <ChatHeader
              room={activeRoom}
              isPersonalNotes={isPersonalNotes}
              isInspectorOpen={inspectorOpen}
              isSearchOpen={searchOpen}
              onToggleSearch={handleToggleSearch}
              onToggleInspector={handleToggleInspector}
              onOpenInvite={handleOpenInviteModal}
              onBackMobile={handleBackMobile}
            />

            {searchOpen && (
              <RoomSearchBar
                messages={activeRoom.messages}
                onSelectMatch={setSearchHighlightId}
                onClose={handleCloseSearch}
              />
            )}

            <Timeline
              room={activeRoom}
              selfUserId={session.userId}
              isPersonalNotes={isPersonalNotes}
              highlightMessageId={searchHighlightId}
              onReply={setReplyToMessage}
              onEdit={handleEditMessage}
              onRedact={handleRedactMessage}
              onToggleReaction={handleToggleReaction}
              onRetry={handleRetryMessage}
              onRemoveFailed={handleRemoveFailedMessage}
              onLoadEarlier={handleLoadEarlier}
            />

            <TypingIndicator room={activeRoom} />

            <Composer
              room={activeRoom}
              isPersonalNotes={isPersonalNotes}
              attachments={attachments}
              onAddFiles={handleAddFiles}
              onRemoveAttachment={removeAttachment}
              onClearAttachments={clearAttachments}
              onPaste={handlePaste}
            />

            <DropOverlay visible={isDragging} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="text-center max-w-sm space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-white dark:bg-[#141B24] border border-slate-200/90 dark:border-slate-800 text-slate-400 flex items-center justify-center">
                <MessageSquareDashed className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                {t.chat.selectRoomTitle}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.chat.selectRoomDesc}
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Right Room Inspector Drawer (Lazy-loaded on demand) */}
      {activeRoom && inspectorOpen && (
        <div
          className="fixed inset-0 z-40 lg:static lg:inset-auto lg:z-auto flex justify-end bg-slate-950/45 backdrop-blur-[2px] lg:backdrop-blur-none lg:bg-transparent"
          onClick={handleCloseInspector}
        >
          <div
            className="w-[min(100vw,24rem)] lg:w-80 h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Suspense fallback={null}>
              <RoomInspector
                room={activeRoom}
                isPersonalNotes={isPersonalNotes}
                onClose={handleCloseInspector}
                onOpenInvite={handleOpenInviteModal}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:inset-x-auto sm:top-4 sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role="alert"
              className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 shadow-sm text-xs flex items-start gap-2.5 ${
                toast.tone === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : toast.tone === 'success'
                    ? 'bg-teal-50 dark:bg-teal-950/90 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-100'
                    : 'bg-white dark:bg-[#19222E] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-teal-600 dark:text-teal-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              )}
              <span className="flex-1 leading-relaxed">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t.common.close}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* On-demand Lazy Modals */}
      <Suspense fallback={null}>
        {lightboxItem && <MediaLightbox />}
        {roomModalOpen && (
          <JoinCreateRoomModal open={roomModalOpen} onClose={handleCloseRoomModal} />
        )}
        {profileModalOpen && (
          <ProfileSettingsModal
            open={profileModalOpen}
            initialTab={profileModalTab}
            onClose={handleCloseProfileModal}
          />
        )}
        {activeRoom && inviteModalOpen && (
          <InviteUserModal
            open={inviteModalOpen}
            room={activeRoom}
            onClose={handleCloseInviteModal}
          />
        )}
      </Suspense>
      {/* Privacy Overlay: Dynamic Watermark & Blur-on-Unfocus Anti-Peep Shield (controlled via VITE_* env vars) */}
      <PrivacyProtectionLayer
        userId={session.userId}
        displayName={session.displayName}
        deviceId={session.deviceId}
        watermarkEnabled={PRIVACY_CONFIG.watermarkEnabled}
        watermarkCustomText={PRIVACY_CONFIG.watermarkText}
        blurOnUnfocusEnabled={PRIVACY_CONFIG.blurOnUnfocusEnabled}
        onBlurChange={setPrivacyBlurred}
      />
    </div>
  );
};
