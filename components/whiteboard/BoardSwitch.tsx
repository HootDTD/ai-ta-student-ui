type BoardSwitchProps = { label: string; checked: boolean; onChange: (checked: boolean) => void };

export function BoardSwitch({ label, checked, onChange }: BoardSwitchProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="menu__item" onClick={() => onChange(!checked)}>
      {label}
      <span aria-hidden="true" className="board-switch" />
    </button>
  );
}
