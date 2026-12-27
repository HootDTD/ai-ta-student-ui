import { X } from "lucide-react";
import Image from "next/image";
import type { Sketch } from "@/lib/inputs/contract";
import { useObjectUrl } from "@/lib/inputs/dom/useObjectUrl";
import type { SketchControls } from "./useSketch";

type SketchTileProps = Pick<SketchControls, "attached" | "edited" | "tileRef" | "open" | "attach" | "remove"> & { sketch: Sketch };

export function SketchTile({ sketch, attached, edited, tileRef, open, attach, remove }: SketchTileProps) {
  const url = useObjectUrl(sketch.thumbnail.blob);
  return (
    <div className="sketch-tile">
      <div className="sketch-tile__frame">
        <button ref={tileRef} type="button" aria-label="Edit sketch" className="sketch-tile__open" onClick={({ currentTarget }) => void open(currentTarget)}>
          <span className="sketch-tile__picture" data-draft={!attached || undefined}>{url !== null && <Image src={url} alt="" fill unoptimized />}</span>
          <span className="sketch-tile__edit">Edit</span>
        </button>
        {attached && <button type="button" className="composer__remove" aria-label="Remove sketch" onClick={remove}><X size={14} aria-hidden="true" /></button>}
      </div>
      {edited && <p className="t-small">Edits not attached</p>}
      {!attached && (
        <div className="sketch-tile__draft">
          <p className="t-small">Draft, not attached</p>
          <div className="sketch-tile__actions">
            <button type="button" onClick={attach}><span className="link link--ui link--strong">Attach</span></button>
            <button type="button" onClick={remove}><span className="link link--ui">Delete</span></button>
          </div>
        </div>
      )}
    </div>
  );
}
