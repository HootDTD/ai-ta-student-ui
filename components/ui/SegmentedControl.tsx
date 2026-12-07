"use client";
import { useId } from "react";
export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  children: React.ReactNode;
}
/** Controlled, automatically activated tabs. Children are the selected panel. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, children }: SegmentedControlProps<T>) {
  const id = useId();
  const current = options.findIndex(option => option.value === value);
  return <><div className="seg" role="tablist" aria-label={label}>
    {options.map((option, index) => <button type="button" key={option.value} id={id + index} className="seg__item" role="tab"
      aria-selected={current === index} aria-controls={id + "-panel"} tabIndex={current === index ? 0 : -1}
      onClick={() => onChange(option.value)} onKeyDown={e => {
        const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: options.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        const target = (next + options.length) % options.length;
        document.getElementById(id + target)?.focus();
        onChange(options[target].value);
      }}>{option.label}</button>)}
  </div><div key={value} className="seg__panel" id={id + "-panel"} role="tabpanel" tabIndex={0} aria-labelledby={id + current}>{children}</div></>;
}
