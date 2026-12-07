"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DUR } from "@/lib/motion";
import { Sheet } from "./Sheet";

export interface MenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  current?: boolean;
  groupStart?: boolean;
  mobileOnly?: boolean;
}
export interface MenuProps {
  label: string;
  trigger: React.ReactNode;
  items: readonly MenuItem[];
  triggerClassName?: string;
  disabled?: boolean;
}

export function Menu({ label, trigger, items, triggerClassName = "t-nav", disabled }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [focusedId, setFocusedId] = useState<string>();
  const [mobile, setMobile] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const last = useRef(false);
  const id = useId();
  useEffect(() => {
    const query = matchMedia("(max-width:679.98px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    if (!open) return;
    list.current?.removeAttribute("inert");
    const nodes = list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    nodes?.[last.current ? nodes.length - 1 : 0]?.focus();
    function outside(event: PointerEvent) {
      if (!mobile && !root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, mobile]);
  function close() {
    list.current?.setAttribute("inert", "");
    setOpen(false);
    button.current?.focus();
  }
  const content = <motion.div ref={list} role="menu" id={id} aria-label={label} className="menu"
    initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: .12 } }} transition={{ duration: DUR.swap }}
    onBlur={event => { if (!mobile && !root.current?.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); close(); return; }
      if (event.key === "Tab" && !mobile) { close(); return; }
      const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
      const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
      const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: nodes.length - 1 }[event.key];
      if (next !== undefined && nodes.length) { event.preventDefault(); nodes[(next + nodes.length) % nodes.length].focus(); }
    }}>
    {items.filter(item => mobile || !item.mobileOnly).map(item => <button type="button" role="menuitem" tabIndex={focusedId === item.id ? 0 : -1}
      onFocus={() => setFocusedId(item.id)}
      key={item.id} className="menu__item" data-group-start={item.groupStart} aria-current={item.current || undefined}
      onClick={() => { close(); item.onSelect(); }}>{item.icon}{item.label}</button>)}
  </motion.div>;
  return <span ref={root} className="menu-anchor">
    <button type="button" className={triggerClassName} ref={button} disabled={disabled} aria-label={label}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); last.current = event.key === "ArrowUp"; setOpen(true); } }}
      onClick={() => { last.current = false; setOpen(!open); }}>{trigger}</button>
    {mobile ? <Sheet side="bottom" title={label} open={open} onClose={close}>{content}</Sheet>
      : <AnimatePresence>{open && content}</AnimatePresence>}
  </span>;
}
