"use client";

/** Wordmark + subtitle heading the entry column (DESIGN 4.2). No owl: the owl peeks behind the button. */
export default function AuthBrand({ subtitle = "AI Teaching Assistant" }: { subtitle?: string }) {
  return (
    <div className="entry__brand">
      <div className="wordmark entry__wordmark">Hoot</div>
      <div className="t-label">{subtitle}</div>
    </div>
  );
}
