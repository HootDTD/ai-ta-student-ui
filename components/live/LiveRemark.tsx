import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Reaction } from "@/lib/inputs/contract";
import { useOverflow } from "./useOverflow";

/** What Hoot said last: three lines, and a button to the rest only when some of it is cut off. */
export function LiveRemark({ remark: { kind, text } }: { remark: Reaction }) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, textRef] = useOverflow();
  if (!expanded && !overflows) return <p ref={textRef} className="live-remark" data-kind={kind}>{text}</p>;
  return (
    <button type="button" className="live-remark__more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <span ref={textRef} className="live-remark" data-kind={kind}>{text}</span>
      <ChevronDown aria-hidden="true" />
    </button>
  );
}
