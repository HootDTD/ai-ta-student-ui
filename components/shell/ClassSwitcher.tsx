"use client";
import { ChevronDown } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
export interface ClassSwitcherProps {
  classes: readonly { id: string; name: string }[];
  classId?: string | null;
  loading?: boolean;
  onSelect: (id: string) => void;
}
export function ClassSwitcher({ classes, classId, loading, onSelect }: ClassSwitcherProps) {
  if (!loading && classes.length === 0) return null;
  const name = loading ? "Loading…" : classes.find(item => item.id === classId)?.name ?? "Select class";
  return <Menu label={`Class: ${name}`} disabled={loading} trigger={<><span className="topbar__class">{name}</span>
    <ChevronDown size={12} aria-hidden="true" className="topbar__chevron" /></>}
    items={classes.map(item => ({ id: item.id, label: item.name, current: item.id === classId, onSelect: () => onSelect(item.id) }))} />;
}
