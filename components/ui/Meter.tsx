import type { CSSProperties } from "react";

export type MeterProps = { value: number; max?: number } & (
  { decorative: true; label?: never } | { decorative?: false; label: string }
);
/** Use decorative for report topic bars. Only coverage, mastery and XP expose quantities. */
export function Meter({ value, max = 100, label, decorative }: MeterProps) {
  const limit = Number.isFinite(max) && max > 0 ? max : 1;
  const now = Number.isFinite(value) ? Math.min(limit, Math.max(0, value)) : 0;
  const semantics = decorative ? { "aria-hidden": true as const } : {
    role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": limit, "aria-valuenow": now,
  };
  return <div className="meter" {...semantics}><span className="meter__fill" style={{ "--v": now / limit } as CSSProperties} /></div>;
}
