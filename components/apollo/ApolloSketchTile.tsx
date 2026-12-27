import { X } from "lucide-react";
import Image from "next/image";
import type { SketchControls } from "@/components/hoot/useSketch";
import type { Sketch } from "@/lib/inputs/contract";
import { useObjectUrl } from "@/lib/inputs/dom/useObjectUrl";

type ApolloSketchTileProps = Pick<SketchControls, "tileRef"> & {
  sketch: Sketch;
  reading: boolean;
  /** A message is being sent: the drawing waits. */
  disabled: boolean;
  onOpen: (opener: HTMLElement) => void;
  onRead: () => void;
  onRemove: () => void;
};

/** A drawing that is not in the answer yet: being read, or waiting to be read. */
export function ApolloSketchTile({ sketch, reading, disabled, tileRef, onOpen, onRead, onRemove }: ApolloSketchTileProps) {
  const url = useObjectUrl(sketch.thumbnail.blob);
  return (
    <div className="sketch-tile">
      <div className="sketch-tile__frame">
        <button ref={tileRef} type="button" aria-label="Edit sketch" className="sketch-tile__open" disabled={disabled} onClick={({ currentTarget }) => onOpen(currentTarget)}>
          <span className="sketch-tile__picture" data-draft={!reading || undefined}>{url !== null && <Image src={url} alt="" fill unoptimized />}</span>
          <span className="sketch-tile__edit">Edit</span>
        </button>
        <button type="button" className="composer__remove" aria-label="Remove sketch" disabled={disabled} onClick={onRemove}><X size={14} aria-hidden="true" /></button>
      </div>
      <div className="sketch-tile__draft">
        <p className="t-small" role="status">{reading ? "Reading your sketch…" : "Not in your answer yet"}</p>
        {!reading && (
          <div className="sketch-tile__actions">
            <button type="button" disabled={disabled} onClick={onRead}><span className="link link--ui link--strong">Read into my answer</span></button>
          </div>
        )}
      </div>
    </div>
  );
}
