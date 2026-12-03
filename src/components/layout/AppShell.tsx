import React, { Suspense, lazy, useCallback, useState } from 'react';
import { AlertTriangle, CheckCircle2, MessageSquareDashed, X } from 'lucide-react';
import { useChat } from '../../store/chatStore';
import { useI18n } from '../../i18n';
import { useMediaUpload } from '../../hooks/useMediaUpload';
import { Sidebar } from './Sidebar';
import { ChatHeader } from '../chat/ChatHeader';
import { ConnectionBanner } from '../chat/ConnectionBanner';
import { Timeline } from '../chat/Timeline';
import { TypingIndicator } from '../chat/TypingIndicator';
import { Composer } from '../chat/Composer';
import { DropOverlay } from '../chat/DropOverlay';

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
    selectRoom,
    setReplyToMessage,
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
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  const activeRoom = activeRoomId ? rooms[activeRoomId] : undefined;
  const isPersonalNotes = Boolean(
    activeRoom && personalNotesRoomId && activeRoom.roomId === personalNotesRoomId,
  );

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
  const handleOpenProfileModal = useCallback(() => setProfileModalOpen(true), []);
  const handleCloseProfileModal = useCallback(() => setProfileModalOpen(false), []);
  const handleOpenInviteModal = useCallback(() => setInviteModalOpen(true), []);
  const handleCloseInviteModal = useCallback(() => setInviteModalOpen(false), []);
  const handleToggleInspector = useCallback(() => setInspectorOpen((v) => !v), []);
  const handleCloseInspector = useCallback(() => setInspectorOpen(false), []);

  const handleBackMobile = useCallback(() => {
    setInspectorOpen(false);
    selectRoom(null);
  }, [selectRoom]);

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
    <div className="h-dvh w-screen overflow-hidden flex bg-[#F6F7F9] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100">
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

        {activeRoom ? (
          <>
            <ChatHeader
              room={activeRoom}
              isPersonalNotes={isPersonalNotes}
              isInspectorOpen={inspectorOpen}
              onToggleInspector={handleToggleInspector}
              onOpenInvite={handleOpenInviteModal}
              onBackMobile={handleBackMobile}
            />

            <Timeline
              room={activeRoom}
              selfUserId={session.userId}
              isPersonalNotes={isPersonalNotes}
              onReply={setReplyToMessage}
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
        <div className="fixed inset-0 z-40 lg:static lg:inset-auto lg:z-auto flex justify-end bg-slate-950/40 lg:bg-transparent">
          <div className="w-full max-w-sm lg:w-80 h-full">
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

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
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
          <ProfileSettingsModal open={profileModalOpen} onClose={handleCloseProfileModal} />
        )}
        {activeRoom && inviteModalOpen && (
          <InviteUserModal
            open={inviteModalOpen}
            room={activeRoom}
            onClose={handleCloseInviteModal}
          />
        )}
      </Suspense>
    </div>
  );
};
