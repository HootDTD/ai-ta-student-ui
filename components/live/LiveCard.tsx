import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { DUR } from "@/lib/motion";
import { LiveRemark } from "./LiveRemark";
import type { LiveController } from "./useLive";

const STOPPED = "Hoot stopped following. Send still works.";
const QUIET = "Hoot follows quietly as you work.";

type LiveCardProps = {
  live: LiveController;
  /** `row` in the composer, `stack` on a narrow board, `panel` beside or above the paper of a wider one. */
  layout: "row" | "stack" | "panel";
  /** The microphone is on, so nothing is read out into it. */
  listening: boolean;
  /** The presence chip, where it shares this card's first row. */
  chip?: ReactNode;
};

/** What Hoot said last, and Ask Hoot. */
export function LiveCard({ live: { presence, failed, remark, canAsk, ask, dismiss }, layout, listening, chip }: LiveCardProps) {
  const enter = { initial: { opacity: 0, y: useReducedMotion() ? 0 : 6 }, animate: { opacity: 1, y: 0 }, transition: { duration: DUR.view } };
  const askRef = useRef<HTMLButtonElement>(null);
  const isOn = presence !== "off";
  const isHint = remark?.kind === "hint";
  const announcement = isHint && !listening ? remark.text : "";
  const dismissHint = () => {
    dismiss();
    askRef.current?.focus();
  };
  return (
    <section aria-label="Hoot" className={`live-card live-card--${layout} t-ui`}>
      <p role="status" className="sr-only">{failed ? STOPPED : announcement}</p>
      {chip}
      <div className="live-card__words">
        {failed && <motion.p {...enter} aria-hidden="true">{STOPPED}</motion.p>}
        {remark && <motion.div key={remark.seq} {...enter}><LiveRemark remark={remark} /></motion.div>}
        {isOn && !remark && layout !== "row" && <motion.p {...enter} className="live-card__quiet">{QUIET}</motion.p>}
      </div>
      {isOn && (
        <button ref={askRef} type="button" className="live-card__ask" aria-disabled={!canAsk} onClick={() => { if (canAsk) ask(); }}>
          <span className="link link--ui link--strong">Ask Hoot</span>
        </button>
      )}
      {isHint && (
        <button type="button" className="icon-btn live-card__close" aria-label="Dismiss hint" onClick={dismissHint}>
          <X aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
