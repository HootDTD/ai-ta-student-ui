"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DUR } from "@/lib/motion";

export interface PopoverProps {
  label: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  triggerClassName?: string;
  /** The edge of the trigger the panel lines up with. */
  align?: "start" | "end";
}

/** Focus/click preview. Keep the trigger and its content in natural tab order. A click in it stays in it: an ancestor
 *  that moved focus on a click would close it. */
export function Popover({ label, trigger, children, triggerClassName, align = "start" }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const restoring = useRef(false);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const anchor = button.current;
    const popup = panel.current;
    popup.showPopover();
    function position() {
      const rect = anchor.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = popup;
      const x = align === "end" ? rect.right - w : rect.left;
      popup.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
      const y = rect.bottom + 4 + h <= innerHeight - 8 ? rect.bottom + 4 : rect.top - h - 4;
      popup.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
    }
    function outside(e: PointerEvent) { if (!root.current?.contains(e.target as Node)) setOpen(false); }
    const observer = new ResizeObserver(position);
    observer.observe(anchor); observer.observe(popup); position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, align]);
  return <span ref={root} onClick={e => e.stopPropagation()} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => { if (e.key === "Escape" && open) { e.stopPropagation(); restoring.current = true; button.current?.focus(); restoring.current = false; setOpen(false); } }}>
    <button type="button" ref={button} className={triggerClassName} aria-label={label} aria-expanded={open}
      aria-controls={open ? id : undefined} onFocus={() => { if (!restoring.current) setOpen(true); }} onClick={() => setOpen(true)}>{trigger}</button>
    <AnimatePresence>{open && <motion.span ref={panel} popover="manual" role="group" aria-label={label} id={id} className="popover"
      initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: .12 } }} transition={{ duration: DUR.swap }}>
      {children}
    </motion.span>}</AnimatePresence>
  </span>;
}
