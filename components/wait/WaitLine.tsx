import { Owl } from "@/components/owl/Owl";
import { RollingLine } from "./RollingLine";
import { StageTrail } from "./StageTrail";

export interface WaitLineProps {
  text: string;
  label?: string;
  /** Omit for a simple loading line. An empty array reserves the trail height. */
  stages?: readonly string[];
  note?: string;
  stage?: string;
  className?: string;
  /** Grading owns an independently mounted, initially empty live region. */
  externalStatus?: boolean;
}
export function WaitLine({ label, text, stages, note, stage, className = "", externalStatus = false }: WaitLineProps) {
  const sentence = text.replaceAll("...", "…");
  return <div className={`row wait ${className}`} data-stage={stage} data-simple={!label && !stages}>
    <div className="row__label">{label}<Owl pose="flying" size="sm" flight="turn" className="turn__owl" /></div>
    <div className="row__body"><div className="wait__line" aria-hidden="true"><RollingLine text={sentence} /></div>
      {!externalStatus && <span className="sr-only" role="status">{sentence}</span>}
      {stages && <StageTrail stages={stages} />}
      {note && <p className="wait__note t-small">{note}</p>}
    </div>
  </div>;
}
