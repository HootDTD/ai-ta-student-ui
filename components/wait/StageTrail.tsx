/** Supply reached stage words only. The last word is the current step. */
export function StageTrail({ stages }: { stages: readonly string[] }) {
  return <ol className="wait__trail" aria-hidden="true">{stages.map((stage, index) =>
    <li key={stage + index} aria-current={index === stages.length - 1 ? "step" : undefined}>{stage}</li>)}</ol>;
}
