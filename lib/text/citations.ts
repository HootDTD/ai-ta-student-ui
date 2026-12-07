export function citationLabel(marker: string): string | null {
  return /^\[([^\[\]\n]+?,\s*p\.\s*\d+(?:[-–]\d+)?)\]$/i.exec(marker)?.[1] ?? null;
}

export function citationNumber(labels: string[], label: string): number {
  const existing = labels.indexOf(label);
  return existing >= 0 ? existing + 1 : labels.push(label);
}
