import Image from "next/image";
import type { Render } from "@/lib/inputs/contract";
import { useObjectUrl } from "@/lib/inputs/dom/useObjectUrl";

/** The sketch a student turn was sent with. */
export function SentWork({ sketch: { blob, width, height } }: { sketch: Render }) {
  const url = useObjectUrl(blob);
  return (
    <div className="sent-sketch" style={{ aspectRatio: width / height, width: `min(100%, ${width}px, ${(288 * width) / height}px)` }}>
      {url !== null && <Image src={url} alt="Your sketch" fill unoptimized className="sent-sketch__picture" />}
    </div>
  );
}
