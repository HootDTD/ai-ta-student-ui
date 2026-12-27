"use client";

import { useId, useRef, useState } from "react";
import { ApolloStage, STAGE_DESCRIPTIONS, STAGE_NAMES, StagePicker } from "@/lib/apollo/stages";

interface Props {
  picker: StagePicker;
  stage: ApolloStage;
  onChange: (stage: ApolloStage) => void;
  disabled?: boolean;
}

/** A press becomes a drag once the pointer has moved this far; under it, it is a click and the knob just glides. */
const DRAG_START_PX = 3;

/** The stages the course serves, as one slider the student sets: how much help the next problem comes with. It
 *  is drawn as a control (a label, a groove, a knob to drag), never as a record of progress, so it carries no
 *  "finished" or "recommended" marks: the recommendation shows only as where the knob starts. A course that serves
 *  one stage gets its name and description with no slider.
 *
 *  The native range input does the choosing (pointer, keyboard, screen readers) and steps from stage to stage. Its
 *  own thumb is invisible: the knob on screen is drawn apart from it so it can move smoothly, following the pointer
 *  through a drag and gliding to the chosen stage on release, on a click and on an arrow key. */
export default function ApolloLadderPicker({ picker, stage, onChange, disabled }: Props) {
  const id = useId();
  const stages = picker.available;
  const index = Math.max(0, stages.indexOf(stage));
  const one = stages.length === 1;
  const press = useRef<{ startX: number; offset: number; moved: boolean } | null>(null);
  // Where the pointer holds the knob through a drag, 0 to 1 along the groove; null when the knob is at rest.
  const [drag, setDrag] = useState<number | null>(null);
  const rest = one ? 0 : index / (stages.length - 1);

  /** The groove the knob's centre travels: the input's box less half a knob at each end. */
  const travel = (input: HTMLInputElement) => {
    const box = input.getBoundingClientRect();
    const thumb = parseFloat(getComputedStyle(input).getPropertyValue("--thumb")) || 0;
    return { left: box.left + thumb / 2, width: Math.max(1, box.width - thumb), thumb };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    const { left, width, thumb } = travel(e.currentTarget);
    // Held by the knob, the knob keeps its place under the pointer; pressed on the groove, it comes to the pointer.
    const fromCentre = e.clientX - (left + rest * width);
    press.current = { startX: e.clientX, offset: Math.abs(fromCentre) <= thumb / 2 ? fromCentre : 0, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The drag still works where capture is refused; the knob then only follows while over the slider.
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    const held = press.current;
    if (!held) return;
    if (!held.moved && Math.abs(e.clientX - held.startX) < DRAG_START_PX) return;
    held.moved = true;
    const { left, width } = travel(e.currentTarget);
    setDrag(Math.min(1, Math.max(0, (e.clientX - held.offset - left) / width)));
  };
  const release = () => {
    press.current = null;
    setDrag(null);
  };

  return (
    <div className="apollo-ladder" role="group" aria-labelledby={one ? undefined : `${id}-ask`}>
      {!one && (
        <>
          <p id={`${id}-ask`} className="apollo-ladder__ask">Choose your level</p>
          <div
            className="apollo-ladder__track"
            data-dragging={drag !== null || undefined}
            style={{ "--pos": drag ?? rest } as React.CSSProperties}
          >
            <div className="apollo-ladder__stops" aria-hidden="true">
              {stages.map((s) => <span key={s} />)}
            </div>
            <input
              type="range"
              className="apollo-ladder__range"
              min={0}
              max={stages.length - 1}
              step={1}
              value={index}
              disabled={disabled}
              aria-labelledby={`${id}-ask`}
              aria-valuetext={STAGE_NAMES[stage]}
              aria-describedby={`${id}-about`}
              onChange={(e) => onChange(stages[Number(e.target.value)])}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={release}
              onPointerCancel={release}
              onLostPointerCapture={release}
            />
            <span className="apollo-ladder__knob" aria-hidden="true" />
          </div>
        </>
      )}
      {/* The names under the stops are a pointer shortcut; the slider is what the keyboard and screen readers use. */}
      <div className="apollo-ladder__names" aria-hidden={!one || undefined}>
        {stages.map((s) => (
          <span key={s} className="apollo-ladder__stop">
            <button
              type="button"
              className="apollo-ladder__name"
              tabIndex={-1}
              disabled={disabled || one}
              onClick={() => onChange(s)}
            >
              {STAGE_NAMES[s]}
            </button>
          </span>
        ))}
      </div>
      <p id={`${id}-about`} className="apollo-ladder__about">{STAGE_DESCRIPTIONS[stage]}</p>
    </div>
  );
}
