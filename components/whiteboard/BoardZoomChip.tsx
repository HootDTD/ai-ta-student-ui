type BoardZoomChipProps = { zoom: number; onPress: () => void };

export function BoardZoomChip({ zoom, onPress }: BoardZoomChipProps) {
  const percent = `${Math.round(zoom * 100)}%`;
  return (
    <button type="button" title="Zoom to fit" aria-label={`${percent}, zoom to fit`} onClick={onPress} className="board-zoom">
      <span className="board-zoom__face board-panel t-label">{percent}</span>
    </button>
  );
}
