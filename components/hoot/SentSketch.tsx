import { AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { BoardDialog } from "@/components/whiteboard/BoardDialog";
import { useObjectUrl } from "@/lib/inputs/dom/useObjectUrl";

const MAX_HEIGHT = 288;
const MAX_ENLARGEMENT = 2;

type SentSketchProps = { blob: Blob | null; width: number; height: number; stored?: boolean };

/** The sketch of a sent turn, uncropped. It keeps its place while its picture is loading, and opens full size.
 * `stored`: the server's dark-on-white picture, not one painted for this theme. */
export function SentSketch({ blob, width, height, stored }: SentSketchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const url = useObjectUrl(blob);
  const close = () => {
    flushSync(() => setIsOpen(false));
    buttonRef.current?.focus();
  };
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Open sketch full size"
        disabled={url === null}
        className="sent-sketch"
        style={{ aspectRatio: width / height, width: `min(100%, ${width}px, ${(MAX_HEIGHT * width) / height}px)` }}
        onClick={() => setIsOpen(true)}
      >
        {url !== null && <Image src={url} alt="" fill unoptimized data-stored={stored} className="sent-sketch__picture" />}
      </button>
      <AnimatePresence>
        {isOpen && url !== null && (
          <BoardDialog label="Your sketch" layout="window" onDismiss={close} onScrimPress={close}>
            <div className="sketch-viewer" onKeyDown={({ key }) => { if (key === "Escape") close(); }}>
              <button type="button" className="icon-btn" aria-label="Close" onClick={close}><X aria-hidden="true" /></button>
              <div className="sketch-viewer__frame">
                <Image src={url} alt="Your sketch" fill unoptimized data-stored={stored} className="sent-sketch__picture"
                  style={{ maxWidth: MAX_ENLARGEMENT * width, maxHeight: MAX_ENLARGEMENT * height }} />
              </div>
            </div>
          </BoardDialog>
        )}
      </AnimatePresence>
    </>
  );
}
