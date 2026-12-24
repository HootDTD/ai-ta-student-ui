"use client";

import { useId } from "react";
import { ApolloStage, STAGE_DESCRIPTIONS, STAGE_NAMES, StagePicker } from "@/lib/apollo/stages";

interface Props {
  picker: StagePicker;
  stage: ApolloStage;
  onChange: (stage: ApolloStage) => void;
  disabled?: boolean;
}

/** The stages the course serves, as one radio group. Every one stays pickable. */
export default function ApolloLadderPicker({ picker, stage, onChange, disabled }: Props) {
  const name = useId();
  return (
    <fieldset className="apollo-ladder" disabled={disabled}>
      <legend className="t-label">Stage</legend>
      {picker.available.map((s) => (
        <label key={s} className="apollo-ladder__row">
          <input type="radio" name={name} value={s} checked={s === stage} onChange={() => onChange(s)} />
          <span className="apollo-ladder__text">
            <span className="apollo-ladder__name">{STAGE_NAMES[s]}</span>
            <span className="t-small">{STAGE_DESCRIPTIONS[s]}</span>
          </span>
          <span className="apollo-ladder__marks">
            {s === picker.recommended.stage && <span className="t-label apollo-ladder__recommended">Recommended</span>}
            {picker.finished.includes(s) && <span className="t-label">Finished</span>}
          </span>
        </label>
      ))}
      <p className="t-small apollo-ladder__reason">{picker.recommended.reason}</p>
    </fieldset>
  );
}
