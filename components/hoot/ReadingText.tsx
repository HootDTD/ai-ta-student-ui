import { useEffect, useRef, useState } from "react";
import MathMarkdown from "@/components/MathMarkdown";

/** One text of a reading: plain words with typeset mathematics. A formula too wide for it scrolls inside it. */
export function ReadingText({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setScrolls(element.scrollWidth > element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [children]);
  return <span ref={ref} className="reading__text" tabIndex={scrolls ? 0 : undefined}><MathMarkdown kind="plain">{children}</MathMarkdown></span>;
}
