"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import Dropzone from "react-dropzone";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Sigma, X } from "lucide-react";
import SpecialCharsPalette from "@/components/SpecialCharsPalette";
import { sendsOnEnter } from "@/lib/chat/enterKey";
import { DUR } from "@/lib/motion";

export type ComposerAttachment = { name: string; dataUrl: string };

export interface ComposerHandle {
  /** Empty the draft (the parent calls this where it used to reset its own input state). */
  clear: () => void;
  /** Put a draft back (a send that failed after the box was cleared). */
  restore: (text: string) => void;
  focus: () => void;
  /** Additive (Hoot): where typing would go on, even while the field has no focus. */
  caret: () => number | null;
  /** Additive (Hoot): change the text without moving the student's caret or leaving the end they are looking at. */
  replace: (text: string, moveCaret: (caret: number) => number) => void;
}

const END_SLACK_PX = 8;

export interface ComposerProps {
  /** Called on SEND or Cmd/Ctrl+Enter with the raw (untrimmed) draft. */
  onSend: (text: string) => void;
  /** Additive (Apollo): Enter sends too, except on a touch keyboard; Shift+Enter is a new line. */
  enterSends?: boolean;
  placeholder?: string;
  /** A request is in flight: SEND disabled. */
  busy?: boolean;
  /** Sending is not possible right now (e.g. no class selected): SEND disabled. */
  blocked?: boolean;
  /** Omit to hide attachment UI entirely. */
  attachments?: readonly ComposerAttachment[];
  onAddFiles?: (files: File[]) => void | Promise<void>;
  onRemoveAttachment?: (index: number) => void;
  /** Show the special-characters palette toggle. */
  symbols?: boolean;
  /** Additive (Apollo): SEND button label; defaults to "Send". */
  sendLabel?: string;
  /** Additive (Apollo): extra controls placed between the toggles and SEND (e.g. Ask Hoot). */
  extraActions?: React.ReactNode;
  /** Additive (Apollo): a line shown inside the top of the composer (e.g. Ask mode status). */
  header?: React.ReactNode;
  /** Additive (Apollo): data-mode on the frame, e.g. "ask" for the dashed border. */
  mode?: string;
  /** Additive (Apollo): disables the textarea itself. */
  inputDisabled?: boolean;
  /** Additive (Apollo): a parent-owned ref mirroring the draft, so a composer that is unmounted
   *  and remounted (the dock during grading) comes back with what the student had typed. */
  draftStore?: { current: string };
  /** Additive (Hoot): shown first in the attachment tray, before the photos (the sketch). */
  trayLead?: React.ReactNode;
  /** Additive (Hoot): something else than text or photos is ready to go, so SEND works with an empty field. */
  sendable?: boolean;
}

/** Shared composer. Owns its draft so typing never re-renders the transcript. */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { onSend, placeholder = "Ask anything about your course…", busy, blocked, attachments, onAddFiles, onRemoveAttachment, symbols = true,
    sendLabel = "Send", extraActions, header, mode, inputDisabled, draftStore, enterSends, trayLead, sendable }, ref) {
  const [draft, setDraft] = useState(() => draftStore?.current ?? "");
  useEffect(() => { if (draftStore) draftStore.current = draft; }, [draft, draftStore]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({
    clear: () => setDraft(""),
    restore: setDraft,
    focus: () => inputRef.current?.focus(),
    caret: () => inputRef.current?.selectionEnd ?? null,
    replace: (text, moveCaret) => {
      const field = inputRef.current;
      if (!field) return;
      const caret = document.activeElement === field ? [moveCaret(field.selectionStart), moveCaret(field.selectionEnd)] as const : null;
      const atEnd = field.scrollHeight - field.clientHeight - field.scrollTop <= END_SLACK_PX;
      // A key pressed before the field shows the new text would report a text without it.
      flushSync(() => setDraft(text));
      if (caret) field.setSelectionRange(...caret);
      if (atEnd) field.scrollTop = field.scrollHeight;
    },
  }), []);

  function insertChar(ch: string) {
    const ta = inputRef.current;
    if (!ta) {
      setDraft((d) => d + ch);
      return;
    }
    const start = ta.selectionStart ?? draft.length;
    const end = ta.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + ch + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + ch.length, start + ch.length);
    });
  }

  const onPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onAddFiles) return;
    const items = Array.from(e.clipboardData.items);
    const files = items
      .filter((i) => i.type.startsWith("image/"))
      .map((i) => i.getAsFile())
      .filter(Boolean) as File[];
    if (files.length) await onAddFiles(files);
  };

  const pending = attachments ?? [];
  const sendDisabled = !!busy || (!draft.trim() && pending.length === 0 && !sendable) || !!blocked;
  const sendKeys = enterSends ? "Enter to send, Shift+Enter for a new line" : "Press ⌘/Ctrl + Enter to send";

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      onSend(draft);
    } else if (enterSends && sendsOnEnter(e.nativeEvent, window.matchMedia("(pointer: coarse)").matches)) {
      e.preventDefault();
      if (!sendDisabled) onSend(draft);
    }
  };

  const frame = (rootProps: React.HTMLAttributes<HTMLDivElement>, dragActive: boolean, open?: () => void, input?: React.ReactNode) => {
    const photosOpen = pending.length > 0 || dragActive;
    const trayOpen = photosOpen || !!trayLead;
    return <div {...rootProps} className="composer" data-drag={dragActive || undefined} data-mode={mode}>
      {input}
      {header}
      {symbols && <div className="composer__palette" data-open={paletteOpen}>
        <div inert={!paletteOpen || undefined}><SpecialCharsPalette onInsert={insertChar} /></div>
      </div>}
      {/* Tray folds like the palette (grid rows), so the composer grows/shrinks instead of jumping by its height. */}
      <div className="composer__tray" data-open={trayOpen}>
      <div inert={!trayOpen || undefined}><div className="composer__attachments">
        <div className="composer__thumbs">
          <AnimatePresence initial={false}>
            {trayLead && <motion.div key="lead" layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: DUR.swap }}>{trayLead}</motion.div>}
            {pending.map((a, i) => (
              <motion.div key={`${a.name}-${i}`} layout className="composer__thumb"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: DUR.swap }}>
                <Image src={a.dataUrl} alt={a.name} fill className="composer__img" sizes="56px" unoptimized />
                {onRemoveAttachment && <button type="button" className="composer__remove" aria-label="Remove" onClick={() => onRemoveAttachment(i)}>
                  <X size={14} aria-hidden="true" />
                </button>}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        {(photosOpen || !trayLead) && <p className="t-small">PNG/JPG up to ~5MB each • max 6 images</p>}
      </div></div>
      </div>
      <textarea
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onPaste={onPaste}
        onKeyDown={onKeyDown}
        rows={2}
        placeholder={dragActive ? "Drop your screenshots…" : placeholder}
        aria-label={placeholder}
        aria-describedby="composer-hint"
        disabled={inputDisabled}
        className="composer__input"
      />
      <div className="composer__actions">
        {symbols && <button type="button" className="composer__toggle" aria-expanded={paletteOpen}
          aria-label={paletteOpen ? "Hide special characters" : "Show special characters"} onClick={() => setPaletteOpen((o) => !o)}>
          <Sigma size={16} aria-hidden="true" /><span className="composer__toggle-label">Symbols</span>
        </button>}
        {open && <button type="button" className="composer__toggle" aria-label="Add image" onClick={open}>
          <ImagePlus size={16} aria-hidden="true" /><span className="composer__toggle-label">Image</span>
        </button>}
        {extraActions}
        {enterSends
          ? <span className="composer__room" aria-hidden="true"><span className="composer__keys">{sendKeys}</span></span>
          : <span className="composer__spacer" />}
        <span id="composer-hint" className="sr-only">{sendKeys}</span>
        <button type="button" className="btn btn--sm composer__send" aria-label={sendLabel} title={sendKeys}
          disabled={sendDisabled} onClick={() => onSend(draft)}>{sendLabel}<kbd className="composer__hint" aria-hidden="true">{enterSends ? "↵" : "⌘↵"}</kbd></button>
      </div>
    </div>;
  };

  if (!onAddFiles) return frame({}, false);
  return <Dropzone onDrop={(files) => onAddFiles(files)} noClick noKeyboard>
    {({ getRootProps, getInputProps, isDragActive, open }) =>
      frame(getRootProps(), isDragActive, open, <input {...getInputProps()} accept="image/*" />)}
  </Dropzone>;
});
