"use client";
import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";

/** Which sections of a side nav are folded, remembered per browser under `storageKey`. */
export function useSideNavFolds(storageKey: string) {
  // Everything starts open; the stored state is read after mount so server and first client render agree.
  const [folded, setFolded] = useState<string[]>([]);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const raw: unknown = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
      setFolded(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : []);
    } catch { /* unreadable: start open */ }
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify(folded)); } catch { /* storage unavailable: fold state is per-visit */ }
  }, [folded, restored, storageKey]);
  return {
    isFolded: (id: string) => folded.includes(id),
    toggle: (id: string) => setFolded(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]),
  };
}

/** The app's left navigation (Hoot and Apollo): one-line rows, grouped; modelled on the Claude app sidebar. */
export function SideNav({ label, children }: { label: string; children: React.ReactNode }) {
  return <nav className="sidenav" aria-label={label}>{children}</nav>;
}

/** Rows that belong together with no heading (the actions at the top). */
export function SideNavGroup({ children }: { children: React.ReactNode }) {
  return <div className="sidenav__group">{children}</div>;
}

export interface SideNavRowProps {
  /** A lucide icon at 18px, `aria-hidden`. Rows in a plain list (chats) have none. */
  icon?: React.ReactNode;
  /** `"page"` for the row whose view fills the main column; `true` for the selected item of a list. */
  current?: boolean | "page";
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}
/** One line: icon + truncating label. Current = ink on the page tone. */
export function SideNavRow({ icon, current, disabled, onClick, children }: SideNavRowProps) {
  return <button type="button" className="sidenav__row" aria-current={current || undefined} disabled={disabled} onClick={onClick}>
    {icon}<span className="sidenav__label">{children}</span>
  </button>;
}

/** A labelled group that folds from its label ("Your courses", "Recents"). Folded content is inert. */
export function SideNavSection({ label, folded, onToggle, children }: { label: string; folded: boolean; onToggle: () => void; children: React.ReactNode }) {
  const id = useId();
  return <section className="sidenav__section" data-open={!folded}>
    <button type="button" id={id} className="t-label sidenav__heading" aria-expanded={!folded} aria-controls={`${id}-panel`} onClick={onToggle}>
      {label}<ChevronDown size={14} aria-hidden="true" className="sidenav__chevron" />
    </button>
    <div className="sidenav__panel" id={`${id}-panel`} role="group" aria-labelledby={id} inert={folded}><div>{children}</div></div>
  </section>;
}

/** A quiet line inside a section: loading and empty states. */
export function SideNavNote({ children }: { children: React.ReactNode }) {
  return <p className="t-small sidenav__note">{children}</p>;
}

/** A chrome link under a section's rows ("View all 36"). */
export function SideNavMore({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <div className="sidenav__more"><button type="button" className="link link--chrome" onClick={onClick}>{children}</button></div>;
}
