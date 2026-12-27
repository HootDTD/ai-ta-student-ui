import Image from "next/image";
import type { Attachment } from "@/lib/inputs/draft/turnDraft";

/** The photos of a student's turn. */
export function TurnImages({ attachments }: { attachments: Attachment[] }) {
  if (attachments.length === 0) return null;
  return (
    <div className="turn__images">
      {attachments.map((a, i) => (
        <div key={i} className="turn__image">
          <Image src={a.dataUrl} alt={a.name} fill className="turn__img" sizes="96px" unoptimized />
        </div>
      ))}
    </div>
  );
}
