import { RollingLine } from "@/components/wait/RollingLine";
/** The caller owns the celebration queue and supplies the current sentence. */
export function RunningHead({ text }: { text: string }) {
  return <div id="running-head" className="t-label"><RollingLine text={text} /></div>;
}
