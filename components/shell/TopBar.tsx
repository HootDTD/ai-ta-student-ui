export interface TopBarProps {
  brand?: "Hoot" | "Apollo";
  leading?: React.ReactNode;
  runningHead?: React.ReactNode;
  children: React.ReactNode;
}
/** Right-side slots are rendered in caller order (class switcher, actions, menu). */
export function TopBar({ brand, leading, runningHead, children }: TopBarProps) {
  return <header className="topbar"><div className="topbar__inner folio">
    {leading}{brand && <span className="wordmark">{brand}</span>}{runningHead}
    <div className="topbar__actions">{children}</div>
  </div></header>;
}
