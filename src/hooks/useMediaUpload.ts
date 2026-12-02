import { useCallback, useEffect, useRef, useState } from 'react';
import type { PendingAttachment } from '../types';
import {
  MAX_ATTACHMENTS_PER_SEND,
  MAX_UPLOAD_BYTES,
  classifyFileKind,
  inspectMediaMetadata,
} from '../api/matrix';
import { interpolate, useI18n } from '../i18n';

interface UseMediaUploadOptions {
  onError: (msg: string) => void;
}

export function useMediaUpload({ onError }: UseMediaUploadOptions) {
  const { t } = useI18n();
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  attachmentsRef.current = attachments;

  // Clean up remaining preview URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of attachmentsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const addFiles = useCallback(
    async (incomingFiles: FileList | File[]) => {
      const list = Array.from(incomingFiles);
      if (list.length === 0) return;

      const currentCount = attachmentsRef.current.length;
      let remainingSlots = MAX_ATTACHMENTS_PER_SEND - currentCount;

      if (remainingSlots <= 0) {
        onError(t.composer.tooManyAttachments);
        return;
      }

      const accepted: PendingAttachment[] = [];
      let overflowed = false;

      for (const file of list) {
        if (remainingSlots <= 0) {
          overflowed = true;
          break;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          onError(interpolate(t.composer.fileTooLarge, { name: file.name }));
          continue;
        }
        if (file.size === 0 && !file.type) {
          onError(interpolate(t.composer.fileTypeUnsupported, { name: file.name }));
          continue;
        }

        const kind = classifyFileKind(file);
        const previewUrl =
          kind === 'image' || kind === 'video' ? URL.createObjectURL(file) : undefined;
        const meta = await inspectMediaMetadata(file, kind, previewUrl);

        accepted.push({
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          kind,
          previewUrl,
          width: meta.width,
          height: meta.height,
          duration: meta.duration,
        });
        remainingSlots -= 1;
      }

      if (overflowed) {
        onError(t.composer.tooManyAttachments);
      }

      if (accepted.length > 0) {
        setAttachments((prev) => [...prev, ...accepted]);
      }
    },
    [onError, t],
  );

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  }, []);

  const handlePaste = useCallback(
    (event: React.ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const files: File[] = [];

      if (clipboard.files && clipboard.files.length > 0) {
        for (let i = 0; i < clipboard.files.length; i += 1) {
          const f = clipboard.files.item(i);
          if (f) files.push(f);
        }
      } else if (clipboard.items && clipboard.items.length > 0) {
        for (let i = 0; i < clipboard.items.length; i += 1) {
          const item = clipboard.items[i];
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (f) files.push(f);
          }
        }
      }

      if (files.length > 0) {
        // Only intercept default paste if clipboard contains binary media/files without plain text override
        const hasText = Boolean(clipboard.getData('text/plain')?.trim());
        if (!hasText) {
          event.preventDefault();
        }
        void addFiles(files);
      }
    },
    [addFiles],
  );

  const handleDragEnter = useCallback((event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  }, []);

  const handleDragOver = useCallback((event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDragLeave = useCallback((event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      dragDepthRef.current = 0;
      setIsDragging(false);
      if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
        void addFiles(event.dataTransfer.files);
      }
    },
    [addFiles],
  );

  return {
    attachments,
    isDragging,
    addFiles,
    removeAttachment,
    clearAttachments,
    handlePaste,
    dragHandlers: {
      onDragEnter: handleDragEnter,
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
    },
  };
}
