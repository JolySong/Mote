import React, { useState } from 'react';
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
import { MediaLightbox } from '../modals/MediaLightbox';
import { RoomInspector } from '../modals/RoomInspector';
import { JoinCreateRoomModal } from '../modals/JoinCreateRoomModal';
import { ProfileSettingsModal } from '../modals/ProfileSettingsModal';
import { InviteUserModal } from '../modals/InviteUserModal';

export const AppShell: React.FC = () => {
  const {
    session,
    rooms,
    activeRoomId,
    personalNotesRoomId,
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

  const {
    attachments,
    isDragging,
    addFiles,
    removeAttachment,
    clearAttachments,
    handlePaste,
    dragHandlers,
  } = useMediaUpload({
    onError: (msg) => pushToast('warning', msg),
  });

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
          onOpenRoomModal={() => setRoomModalOpen(true)}
          onOpenProfileModal={() => setProfileModalOpen(true)}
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
              onToggleInspector={() => setInspectorOpen((v) => !v)}
              onOpenInvite={() => setInviteModalOpen(true)}
              onBackMobile={() => {
                setInspectorOpen(false);
                selectRoom(null);
              }}
            />

            <Timeline
              room={activeRoom}
              selfUserId={session.userId}
              isPersonalNotes={isPersonalNotes}
              onReply={setReplyToMessage}
              onRetry={(messageId) => void retryMessage(activeRoom.roomId, messageId)}
              onRemoveFailed={(messageId) => removeFailedMessage(activeRoom.roomId, messageId)}
              onLoadEarlier={() => void loadEarlierHistory(activeRoom.roomId)}
            />

            <TypingIndicator room={activeRoom} />

            <Composer
              room={activeRoom}
              isPersonalNotes={isPersonalNotes}
              attachments={attachments}
              onAddFiles={(files) => void addFiles(files)}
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

      {/* Right Room Inspector Drawer (Desktop side panel / Mobile overlay) */}
      {activeRoom && inspectorOpen && (
        <div className="fixed inset-0 z-40 lg:static lg:inset-auto lg:z-auto flex justify-end bg-slate-950/40 lg:bg-transparent">
          <div className="w-full max-w-sm lg:w-80 h-full">
            <RoomInspector
              room={activeRoom}
              isPersonalNotes={isPersonalNotes}
              onClose={() => setInspectorOpen(false)}
              onOpenInvite={() => setInviteModalOpen(true)}
            />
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

      {/* Modals */}
      <MediaLightbox />
      <JoinCreateRoomModal open={roomModalOpen} onClose={() => setRoomModalOpen(false)} />
      <ProfileSettingsModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
      {activeRoom && (
        <InviteUserModal
          open={inviteModalOpen}
          room={activeRoom}
          onClose={() => setInviteModalOpen(false)}
        />
      )}
    </div>
  );
};
