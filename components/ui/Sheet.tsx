"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { DUR, EASE } from "@/lib/motion";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: "left" | "right" | "bottom";
  children: React.ReactNode;
}

function SheetPage({ onClose, title, side = "left", children }: Omit<SheetProps, "open">) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const present = useIsPresent();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const offscreen = side === "bottom" ? { y: "100%" } : { x: side === "left" ? "-100%" : "100%" };
  return <motion.dialog ref={ref} className={`sheet sheet--${side}`} aria-labelledby={id}
    initial={offscreen} animate={{ x: 0, y: 0 }} exit={{ ...offscreen, transition: { duration: DUR.swap } }}
    transition={{ duration: DUR.page, ease: EASE.out }}
    onCancel={event => { event.preventDefault(); if (present) onClose(); }}
    onPointerDown={event => {
      if (!present || event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
    <div className="sheet__head"><button type="button" className="link link--chrome" onClick={onClose}>← Back</button><span className="t-label" id={id}>{title}</span></div>
    {children}
  </motion.dialog>;
}

const wideQuery = "(min-width:1200px)";
function subscribeWide(notify: () => void) {
  const media = window.matchMedia(wideQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

/** True when a side sheet renders as a modal dialog (below the in-layout breakpoint). Call from event handlers:
 *  a modal sheet covers the page, so picking something in it should close it; an in-layout rail stays. */
export function sheetIsModal() {
  return !window.matchMedia(wideQuery).matches;
}

/** A modal page. Native dialog makes the background inert and contains keyboard focus. */
export function Sheet({ open, ...props }: SheetProps) {
  const wide = useSyncExternalStore(subscribeWide, () => matchMedia(wideQuery).matches, () => false);
  const inLayout = wide && props.side !== "bottom";
  // A breakpoint crossing is not a user action: a rail that was open in the layout collapses (its normal exit)
  // and asks the owner to close, instead of re-opening as a modal sheet sliding over the page.
  const [lastInLayout, setLastInLayout] = useState(inLayout);
  const [carried, setCarried] = useState(false);
  if (lastInLayout !== inLayout) {
    setLastInLayout(inLayout);
    setCarried(!inLayout && open);
  } else if (carried && !open) {
    setCarried(false);
  }
  const { onClose } = props;
  useEffect(() => { if (carried) onClose(); }, [carried, onClose]);
  if (inLayout) {
    // One movement: the column's width grows from 0 to the rail's own width (content clipped,
    // fixed-width inside so nothing rewraps) while the main column reflows in step.
    return <AnimatePresence initial={false}>
      {open && <motion.div key="rail" className="rail-clip" data-side={props.side === "right" ? "right" : "left"}
        initial={{ width: 0 }} animate={{ width: "auto" }} exit={{ width: 0 }}
        transition={{ duration: DUR.rail, ease: EASE.out }}>
        <aside className={props.side === "right" ? "rail rail--side" : "rail"} aria-label={props.title}>{props.children}</aside>
      </motion.div>}
    </AnimatePresence>;
  }
  return <AnimatePresence>{open && !carried && <SheetPage key="sheet" {...props} />}</AnimatePresence>;
}
