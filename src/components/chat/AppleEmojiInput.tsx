import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { parse } from '@twemoji/parser';

// Same Apple 64px artwork & CDN mirrors as UnifiedEmoji.tsx for 100% visual consistency
const APPLE_MIRROR_BASES = [
  'https://registry.npmmirror.com/emoji-datasource-apple/15.1.2/files/img/apple/64/',
  'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/',
];

const ASCII_ONLY_REGEX = /^[\x00-\x7F]*$/;
const appleCandidateCache = new Map<string, string[] | null>();

function resolveApplePngCandidates(emoji: string): string[] | null {
  if (!emoji) return null;
  if (appleCandidateCache.has(emoji)) {
    return appleCandidateCache.get(emoji) ?? null;
  }

  const entities = parse(emoji, { assetType: 'svg' });
  if (entities.length === 0 || !entities[0].url) {
    appleCandidateCache.set(emoji, null);
    return null;
  }

  const url = entities[0].url;
  const twemojiName = url.slice(url.lastIndexOf('/') + 1).replace(/\.svg$/, '');
  const padded = twemojiName
    .split('-')
    .map((p) => p.padStart(4, '0'))
    .join('-');
  const parts = padded.split('-');

  const candidates: string[] = [padded];
  const withoutFe0f = parts.filter((p) => p !== 'fe0f').join('-');
  if (withoutFe0f !== padded) {
    candidates.push(withoutFe0f);
  } else if (parts.length === 3 && parts[2] === '20e3') {
    candidates.push([parts[0], 'fe0f', parts[2]].join('-'));
  } else if (parts.length === 1) {
    candidates.push(`${padded}-fe0f`);
  }

  if (appleCandidateCache.size > 4000) {
    appleCandidateCache.clear();
  }
  appleCandidateCache.set(emoji, candidates);
  return candidates;
}

function createAppleEmojiImg(emoji: string): HTMLImageElement | Text {
  const candidates = resolveApplePngCandidates(emoji);
  if (!candidates || candidates.length === 0) {
    return document.createTextNode(emoji);
  }

  const img = document.createElement('img');
  img.alt = emoji;
  img.dataset.emoji = emoji;
  img.draggable = false;
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.className =
    'inline-block h-[1.22em] w-[1.22em] mx-[0.04em] align-[-0.2em] object-contain select-text';

  let stage = 0;
  const totalStages = candidates.length * APPLE_MIRROR_BASES.length;
  const applyStage = (s: number) => {
    const mirrorIdx = Math.floor(s / candidates.length);
    const candIdx = s % candidates.length;
    img.src = `${APPLE_MIRROR_BASES[mirrorIdx]}${candidates[candIdx]}.png`;
  };

  img.onerror = () => {
    stage += 1;
    if (stage < totalStages) {
      applyStage(stage);
    } else if (img.parentNode) {
      img.parentNode.replaceChild(document.createTextNode(emoji), img);
    }
  };

  applyStage(0);
  return img;
}

function appendTextWithAppleEmojis(parent: Node, raw: string) {
  if (!raw) return;
  if (ASCII_ONLY_REGEX.test(raw)) {
    parent.appendChild(document.createTextNode(raw));
    return;
  }

  const entities = parse(raw, { assetType: 'svg' });
  if (entities.length === 0) {
    parent.appendChild(document.createTextNode(raw));
    return;
  }

  let cursor = 0;
  for (const ent of entities) {
    const [start, end] = ent.indices;
    if (start > cursor) {
      parent.appendChild(document.createTextNode(raw.slice(cursor, start)));
    }
    parent.appendChild(createAppleEmojiImg(ent.text));
    cursor = end;
  }
  if (cursor < raw.length) {
    parent.appendChild(document.createTextNode(raw.slice(cursor)));
  }
}

function buildFragmentFromPlainText(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (!text) return frag;

  const lines = text.split('\n');
  lines.forEach((line, idx) => {
    if (idx > 0) {
      frag.appendChild(document.createElement('br'));
    }
    if (line) {
      appendTextWithAppleEmojis(frag, line);
    }
  });

  // Trailing newline requires a sentinel <br> so the browser displays the empty final line
  if (text.endsWith('\n')) {
    const sentinel = document.createElement('br');
    sentinel.dataset.sentinel = 'true';
    frag.appendChild(sentinel);
  }

  return frag;
}

function serializeNode(node: Node, isRoot = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\u200B/g, '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName;

  if (tag === 'IMG') {
    return el.dataset.emoji || el.getAttribute('alt') || '';
  }
  if (tag === 'BR') {
    if (el.dataset.sentinel === 'true') return '';
    return '\n';
  }

  const children = Array.from(el.childNodes);
  let out = '';

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (
      child.nodeType === Node.ELEMENT_NODE &&
      (child as HTMLElement).tagName === 'BR' &&
      isRoot &&
      i === children.length - 1 &&
      (child as HTMLElement).dataset.sentinel !== 'true'
    ) {
      // Browsers sometimes leave a single trailing <br> in an otherwise empty or ending contenteditable
      const hasOnlyBr = children.length === 1;
      if (hasOnlyBr) continue;
    }

    if (
      child.nodeType === Node.ELEMENT_NODE &&
      ((child as HTMLElement).tagName === 'DIV' || (child as HTMLElement).tagName === 'P')
    ) {
      if (i > 0 && !out.endsWith('\n')) {
        out += '\n';
      }
      out += serializeNode(child, false);
    } else {
      out += serializeNode(child, false);
    }
  }

  return out;
}

function getSelectionPlainOffset(root: HTMLElement): { start: number; end: number } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }

  const offsetForBoundary = (targetContainer: Node, targetOffset: number): number => {
    const preRange = document.createRange();
    preRange.selectNodeContents(root);
    preRange.setEnd(targetContainer, targetOffset);
    const cloned = preRange.cloneContents();
    const wrapper = document.createElement('div');
    wrapper.appendChild(cloned);
    return serializeNode(wrapper, false).length;
  };

  return {
    start: offsetForBoundary(range.startContainer, range.startOffset),
    end: offsetForBoundary(range.endContainer, range.endOffset),
  };
}

function setSelectionPlainOffset(root: HTMLElement, targetOffset: number) {
  const sel = window.getSelection();
  if (!sel) return;

  let remaining = Math.max(0, targetOffset);

  const walk = (node: Node): { container: Node; offset: number } | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = (node.textContent || '').length;
      if (remaining <= len) {
        return { container: node, offset: remaining };
      }
      remaining -= len;
      return null;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as HTMLElement;
    const children = Array.from(el.childNodes);

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.nodeType === Node.TEXT_NODE) {
        const found = walk(child);
        if (found) return found;
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const childEl = child as HTMLElement;
        if (childEl.tagName === 'IMG') {
          const tokenLen = (childEl.dataset.emoji || childEl.getAttribute('alt') || '').length;
          if (remaining === 0) {
            return { container: el, offset: i };
          }
          if (remaining <= tokenLen) {
            return { container: el, offset: i + 1 };
          }
          remaining -= tokenLen;
        } else if (childEl.tagName === 'BR') {
          if (childEl.dataset.sentinel === 'true') {
            return { container: el, offset: i };
          }
          if (remaining === 0) {
            return { container: el, offset: i };
          }
          remaining -= 1;
          if (remaining === 0) {
            return { container: el, offset: i + 1 };
          }
        } else {
          if (
            (childEl.tagName === 'DIV' || childEl.tagName === 'P') &&
            i > 0
          ) {
            if (remaining === 0) return { container: el, offset: i };
            remaining -= 1;
          }
          const found = walk(childEl);
          if (found) return found;
        }
      }
    }

    return null;
  };

  const pos = walk(root);
  const range = document.createRange();
  if (pos) {
    range.setStart(pos.container, pos.offset);
  } else {
    // Place before trailing sentinel <br> if present, otherwise at end
    const last = root.lastChild;
    if (
      last &&
      last.nodeType === Node.ELEMENT_NODE &&
      (last as HTMLElement).tagName === 'BR' &&
      (last as HTMLElement).dataset.sentinel === 'true'
    ) {
      range.setStartBefore(last);
    } else {
      range.selectNodeContents(root);
      range.collapse(false);
    }
  }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

/**
 * Upgrades any raw Unicode emoji typed via native OS keyboards (Win+., iOS/Android emoji keyboard)
 * inside text nodes into unified Apple <img> nodes while keeping the caret position exact.
 */
function upgradeRawEmojisInDom(root: HTMLElement): boolean {
  let upgraded = false;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const val = cur.nodeValue || '';
    if (val && !ASCII_ONLY_REGEX.test(val)) {
      textNodes.push(cur as Text);
    }
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue || '';
    const entities = parse(raw, { assetType: 'svg' });
    if (entities.length === 0) continue;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (const ent of entities) {
      const [start, end] = ent.indices;
      if (start > cursor) {
        frag.appendChild(document.createTextNode(raw.slice(cursor, start)));
      }
      frag.appendChild(createAppleEmojiImg(ent.text));
      cursor = end;
    }
    if (cursor < raw.length) {
      frag.appendChild(document.createTextNode(raw.slice(cursor)));
    }
    textNode.parentNode?.replaceChild(frag, textNode);
    upgraded = true;
  }

  return upgraded;
}

export interface AppleEmojiInputHandle {
  focus: (cursorPos?: number) => void;
  blur: () => void;
  insertAtCursor: (snippet: string, refocus?: boolean) => void;
  replaceRange: (start: number, end: number, replacement: string, refocus?: boolean) => void;
  getCursorOffset: () => number;
}

interface AppleEmojiInputProps {
  value: string;
  onChange: (nextValue: string, cursorPos: number) => void;
  onCursorChange?: (value: string, cursorPos: number) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>, isComposing: boolean) => void;
  onPasteFiles?: (event: React.ClipboardEvent) => void;
  ariaLabel: string;
  className?: string;
}

export const AppleEmojiInput = forwardRef<AppleEmojiInputHandle, AppleEmojiInputProps>(
  (
    {
      value,
      onChange,
      onCursorChange,
      onFocus,
      onBlur,
      onKeyDown,
      onPasteFiles,
      ariaLabel,
      className = '',
    },
    ref,
  ) => {
    const editorRef = useRef<HTMLDivElement | null>(null);
    const lastRenderedValueRef = useRef<string>('');
    const lastSelectionRef = useRef<{ start: number; end: number }>({
      start: value.length,
      end: value.length,
    });
    const isComposingRef = useRef(false);
    const lastCompositionEndRef = useRef(0);

    const renderPlainTextToDom = useCallback((nextText: string) => {
      const el = editorRef.current;
      if (!el) return;
      el.replaceChildren();
      if (nextText) {
        el.appendChild(buildFragmentFromPlainText(nextText));
      }
      lastRenderedValueRef.current = nextText;
    }, []);

    // Sync external value changes (e.g. room switch, send clear, entering edit mode)
    useEffect(() => {
      if (value === lastRenderedValueRef.current) return;
      renderPlainTextToDom(value);
      lastSelectionRef.current = { start: value.length, end: value.length };
    }, [value, renderPlainTextToDom]);

    const rememberSelection = useCallback(() => {
      const el = editorRef.current;
      if (!el) return null;
      const sel = getSelectionPlainOffset(el);
      if (sel) {
        lastSelectionRef.current = sel;
      }
      return sel;
    }, []);

    const commitProgrammaticEdit = useCallback(
      (start: number, end: number, replacement: string, refocus = true) => {
        const el = editorRef.current;
        const current = lastRenderedValueRef.current;
        const safeStart = Math.max(0, Math.min(start, current.length));
        const safeEnd = Math.max(safeStart, Math.min(end, current.length));
        const nextText = `${current.slice(0, safeStart)}${replacement}${current.slice(safeEnd)}`;
        const nextCursor = safeStart + replacement.length;

        renderPlainTextToDom(nextText);
        lastSelectionRef.current = { start: nextCursor, end: nextCursor };
        onChange(nextText, nextCursor);

        window.requestAnimationFrame(() => {
          if (!el) return;
          if (refocus) {
            el.focus();
            setSelectionPlainOffset(el, nextCursor);
          }
          el.scrollTop = el.scrollHeight;
        });
      },
      [onChange, renderPlainTextToDom],
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: (cursorPos?: number) => {
          const el = editorRef.current;
          if (!el) return;
          el.focus();
          const target =
            typeof cursorPos === 'number'
              ? cursorPos
              : Math.min(lastSelectionRef.current.end, lastRenderedValueRef.current.length);
          setSelectionPlainOffset(el, target);
          lastSelectionRef.current = { start: target, end: target };
        },
        blur: () => {
          editorRef.current?.blur();
        },
        insertAtCursor: (snippet: string, refocus = true) => {
          const el = editorRef.current;
          const liveSel = el && document.activeElement === el ? getSelectionPlainOffset(el) : null;
          const range = liveSel || lastSelectionRef.current;
          commitProgrammaticEdit(range.start, range.end, snippet, refocus);
        },
        replaceRange: (start: number, end: number, replacement: string, refocus = true) => {
          commitProgrammaticEdit(start, end, replacement, refocus);
        },
        getCursorOffset: () => {
          const el = editorRef.current;
          if (el && document.activeElement === el) {
            const live = getSelectionPlainOffset(el);
            if (live) return live.end;
          }
          return lastSelectionRef.current.end;
        },
      }),
      [commitProgrammaticEdit],
    );

    const syncFromDom = useCallback(
      (upgradeEmojis: boolean) => {
        const el = editorRef.current;
        if (!el) return;

        let cursorBefore = getSelectionPlainOffset(el)?.end;
        if (upgradeEmojis) {
          const didUpgrade = upgradeRawEmojisInDom(el);
          if (didUpgrade && typeof cursorBefore === 'number') {
            setSelectionPlainOffset(el, cursorBefore);
          }
        }

        const serialized = serializeNode(el, true);
        if (!serialized && el.childNodes.length > 0) {
          el.replaceChildren();
        }

        const liveSel = getSelectionPlainOffset(el);
        const cursorPos = liveSel?.end ?? cursorBefore ?? serialized.length;
        lastSelectionRef.current = liveSel || { start: cursorPos, end: cursorPos };
        lastRenderedValueRef.current = serialized;
        onChange(serialized, cursorPos);
      },
      [onChange],
    );

    const handleInput = () => {
      if (isComposingRef.current) return;
      syncFromDom(true);
    };

    const handleCompositionStart = () => {
      isComposingRef.current = true;
    };

    const handleCompositionEnd = () => {
      isComposingRef.current = false;
      lastCompositionEndRef.current = performance.now();
      syncFromDom(true);
    };

    const handleKeyDownInternal = (event: React.KeyboardEvent<HTMLDivElement>) => {
      const native = event.nativeEvent as KeyboardEvent & { keyCode?: number };
      const composing =
        native.isComposing ||
        isComposingRef.current ||
        event.key === 'Process' ||
        event.keyCode === 229 ||
        native.keyCode === 229 ||
        performance.now() - lastCompositionEndRef.current < 80;

      // Handle Shift+Enter cleanly with explicit newline + sentinel <br>
      if (!composing && event.key === 'Enter' && event.shiftKey) {
        event.preventDefault();
        const el = editorRef.current;
        const liveSel = el ? getSelectionPlainOffset(el) : null;
        const range = liveSel || lastSelectionRef.current;
        commitProgrammaticEdit(range.start, range.end, '\n', true);
        return;
      }

      onKeyDown?.(event, composing);
    };

    const handleKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        const sel = rememberSelection();
        if (sel) {
          onCursorChange?.(lastRenderedValueRef.current, sel.end);
        }
      }
    };

    const handleClick = () => {
      const sel = rememberSelection();
      if (sel) {
        onCursorChange?.(lastRenderedValueRef.current, sel.end);
      }
    };

    const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
      const items = event.clipboardData?.items;
      const hasFile = Boolean(
        event.clipboardData?.files?.length ||
          (items && Array.from(items).some((it) => it.kind === 'file')),
      );

      if (hasFile && onPasteFiles) {
        onPasteFiles(event);
        return;
      }

      const plain = event.clipboardData?.getData('text/plain');
      if (typeof plain === 'string') {
        event.preventDefault();
        const normalized = plain.replace(/\r\n?/g, '\n');
        const el = editorRef.current;
        const liveSel = el ? getSelectionPlainOffset(el) : null;
        const range = liveSel || lastSelectionRef.current;
        commitProgrammaticEdit(range.start, range.end, normalized, true);
      }
    };

    const handleCopyOrCut = (event: React.ClipboardEvent<HTMLDivElement>, isCut: boolean) => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return;

      const wrapper = document.createElement('div');
      wrapper.appendChild(range.cloneContents());
      const plain = serializeNode(wrapper, false);
      event.preventDefault();
      event.clipboardData.setData('text/plain', plain);

      if (isCut) {
        const offsets = getSelectionPlainOffset(el);
        if (offsets) {
          commitProgrammaticEdit(offsets.start, offsets.end, '', true);
        }
      }
    };

    return (
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        onInput={handleInput}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onKeyDown={handleKeyDownInternal}
        onKeyUp={handleKeyUp}
        onClick={handleClick}
        onFocus={() => {
          rememberSelection();
          onFocus?.();
        }}
        onBlur={() => {
          rememberSelection();
          onBlur?.();
        }}
        onPaste={handlePaste}
        onCopy={(e) => handleCopyOrCut(e, false)}
        onCut={(e) => handleCopyOrCut(e, true)}
        className={`w-full min-w-0 min-h-[24px] overflow-y-auto bg-transparent py-0 sm:py-2 px-0 sm:px-1.5 text-[16px] sm:text-[length:var(--chat-font-size,14.5px)] leading-[1.45] sm:leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none max-h-32 sm:max-h-40 whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${className}`}
      />
    );
  },
);

AppleEmojiInput.displayName = 'AppleEmojiInput';
