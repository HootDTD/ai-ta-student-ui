"use client";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DUR, OWL_FRAME_MS } from "@/lib/motion";
import { flightFrames, owlFrames, type OwlPose, type OwlSize } from "./owlFrames";

export interface OwlProps {
  pose: OwlPose;
  size: OwlSize;
  /** Enables shared movement on a wide page. Pass "report" for the longer flight. */
  flight?: "turn" | "report";
  className?: string;
}

// Last measured page width class. A freshly mounted owl (the dock's grading row, a new wait row) must carry its
// layoutId on its FIRST render or framer has no shared-layout hand-off from the owl that just unmounted; measuring
// in a layout effect alone would mount it with layoutId undefined and the owl would cut instead of fly.
let lastWide = false;

export function Owl({ pose, size, flight, className = "" }: OwlProps) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"flying" | "land" | null>(null);
  const [wide, setWide] = useState(() => lastWide);
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    if (!node || !flight) return;
    const page = node.closest(".main") ?? document.documentElement;
    const update = (width: number) => { lastWide = width >= 940; setWide(lastWide); };
    update(page.clientWidth);
    const observer = new ResizeObserver(([entry]) => update(entry.contentRect.width));
    observer.observe(page);
    return () => observer.disconnect();
  }, [node, flight]);
  useEffect(() => {
    if (phase !== "land") return;
    const timer = setTimeout(() => setPhase(null), OWL_FRAME_MS);
    return () => clearTimeout(timer);
  }, [phase]);
  const previousPose = useRef(pose);
  useLayoutEffect(() => {
    if (previousPose.current === "flying" && pose !== "flying" && !reduced) setPhase("land");
    previousPose.current = pose;
  }, [pose, reduced]);
  const active = reduced ? (pose === "flying" ? "hover" : pose) : pose === "flying" ? pose : phase ?? pose;
  return <motion.span ref={setNode} aria-hidden="true" className={`owl ${className}`} data-pose={active} data-size={size}
    layoutId={flight && wide && !reduced ? "owl" : undefined}
    transition={{ layout: { type: "tween", ease: "linear", duration: flight === "report" ? .48 : DUR.page } }}
    onLayoutAnimationStart={() => setPhase("flying")} onLayoutAnimationComplete={() => setPhase("land")}>
    {(active === "flying" ? flightFrames : [active] as const).map(frame => {
      const [width, height, scale] = owlFrames[frame];
      return <Image key={frame} src={`/owl/${frame}.png`} alt="" width={width} height={height}
        unoptimized draggable={false} style={{ height: `calc(var(--owl-size) * ${scale})`, width: "auto" }} />;
    })}
    {active === "flying" && <Image className="owl__reduced" src="/owl/hover.png" alt="" width={185} height={160}
      draggable={false} unoptimized style={{height:"calc(var(--owl-size) * .8)", width:"auto"}}/>}
  </motion.span>;
}
