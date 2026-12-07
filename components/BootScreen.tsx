"use client";

import { useEffect, useState } from "react";
import { Owl } from "./owl/Owl";

/** How long a boot/auth check may take before the boot screen is shown at all. */
const BOOT_GRACE_MS = 600;

/**
 * Full-page boot wait (DESIGN 4.2): flying owl, wordmark, optional label.
 * A check that resolves inside the grace never shows it: until then the root
 * is just the page colour (still `aria-busy`, still announcing), so a fast
 * auth check goes straight from paper to the app with no boot flash.
 */
export default function BootScreen({ label }: { label?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), BOOT_GRACE_MS);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="boot" aria-busy="true" data-shown={shown}>
      {shown && <Owl pose="flying" size="md" />}
      <div className="wordmark boot__wordmark" aria-hidden={!shown}>Hoot</div>
      {label ? <p className="t-label boot__label" role="status">{label}</p> : <span className="sr-only" role="status">Loading…</span>}
    </div>
  );
}
