import { useReducedMotion } from "framer-motion";
import { type RefObject, useEffect, useRef } from "react";
import { drawBars, follow, MAX_BARS, stepHeights, waveHeights } from "@/lib/voice/levelMeter";
import type { VoiceController } from "./useVoice";

const WAVE_MS = 1_000 / 12;
const STEP_MS = 250;

export function useLevelMeter(level: VoiceController["level"], active: boolean): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const history = useRef<number[]>([]);
  const reduced = useReducedMotion() === true;
  useEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    const latest = () => history.current.at(-1) ?? 0;
    const draw = () => drawBars(canvas, reduced ? stepHeights(latest()) : waveHeights(history.current, canvas.clientWidth));
    const interval = reduced ? STEP_MS : WAVE_MS;
    const advance = () => {
      history.current = [...history.current, follow(latest(), level.current, interval)].slice(-MAX_BARS);
      draw();
    };
    draw();
    if (!active) return;
    const timer = setInterval(advance, interval);
    return () => clearInterval(timer);
  }, [level, active, reduced]);
  return ref;
}
