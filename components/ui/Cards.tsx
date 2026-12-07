"use client";

/** A responsive grid of `Card`s. */
export function CardGrid({ children }: { children: React.ReactNode }) {
  return <ul className="cards">{children}</ul>;
}

export interface CardProps {
  title: React.ReactNode;
  /** A mono label under the title. */
  meta?: React.ReactNode;
  /** Sits at the card's foot, above the card-wide target: text, or its own link/button. */
  footer?: React.ReactNode;
  /** Marks the selected item (8px ink square at the foot, `aria-current`). */
  current?: boolean;
  onOpen: () => void;
}
/** A tonal block whose whole surface opens it (the title button is stretched over the card). */
export function Card({ title, meta, footer, current, onOpen }: CardProps) {
  return <li className="card" data-current={current || undefined}>
    <button type="button" className="card__open" aria-current={current || undefined} onClick={onOpen}>
      <span className="t-h3 card__title">{title}</span>
    </button>
    {meta && <span className="t-label">{meta}</span>}
    {(footer || current) && <span className="card__footer">{footer ?? <span className="t-label">Current</span>}</span>}
  </li>;
}
