"use client";

interface Props {
  onInsert: (ch: string) => void;
}

const GROUPS: Array<{ label: string; chars: string[] }> = [
  { label: "Greek", chars: ["ρ", "π", "θ", "φ", "ω", "Δ", "Σ", "∫", "∂"] },
  { label: "Powers", chars: ["²", "³", "₁", "₂", "₃"] },
  { label: "Operators", chars: ["×", "÷", "±", "√"] },
  { label: "Relations", chars: ["=", "≠", "≈", "≤", "≥"] },
  { label: "Brackets", chars: ["(", ")", "[", "]"] },
];

export default function SpecialCharsPalette({ onInsert }: Props) {
  return (
    <div className="char-palette">
      <div className="char-palette__grid" role="group">
        {GROUPS.map((group) => (
          <div key={group.label} className="char-palette__row">
            <span className="t-label char-palette__label">{group.label}</span>
            {group.chars.map((ch) => (
              <button
                key={ch}
                type="button"
                className="char-palette__key"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsert(ch)}
                aria-label={`Insert ${ch}`}
              >
                {ch}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
