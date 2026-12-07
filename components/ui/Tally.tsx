import { Meter } from "./Meter";
export interface TallyProps { addressed: number; total: number; }
export function Tally({ addressed, total }: TallyProps) {
  const max = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  const now = Number.isFinite(addressed) ? Math.max(0, Math.min(max, Math.floor(addressed))) : 0;
  if (!max) return null;
  if (max > 12) return <Meter label="Topics addressed" value={now} max={max} />;
  return <div className="tally" role="progressbar" aria-label="Topics addressed" aria-valuemin={0} aria-valuemax={max} aria-valuenow={now}>
    {Array.from({ length: max }, (_, index) => <span key={index} aria-hidden="true" data-addressed={index < now} />)}
  </div>;
}
