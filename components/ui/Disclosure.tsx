"use client";
import { useId, useState } from "react";

export interface DisclosureProps {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** false: no landmark, for a disclosure that repeats down a page (one per chat turn). */
  landmark?: boolean;
}
export function Disclosure({ summary, children, defaultOpen = false, open, onOpenChange, landmark = true }: DisclosureProps) {
  const [local, setLocal] = useState(defaultOpen);
  const expanded = open ?? local;
  const id = useId();
  return <div className="disclosure" data-open={expanded}>
    <button type="button" id={id} className="disclosure__summary t-h3" aria-expanded={expanded} aria-controls={id + "-panel"}
      onClick={() => { setLocal(!expanded); onOpenChange?.(!expanded); }}>{summary}<span className="disclosure__mark" aria-hidden="true">+</span></button>
    <div className="disclosure__panel" id={id + "-panel"} role={landmark ? "region" : "group"} aria-labelledby={id} inert={!expanded}><div>{children}</div></div>
  </div>;
}
