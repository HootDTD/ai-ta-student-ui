"use client";
import { Ellipsis, Moon, Sun } from "lucide-react";
import { APOLLO_ONLY } from "@/lib/flags";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { useTheme } from "./useTheme";

export interface AppMenuProps {
  app: "Hoot" | "Apollo";
  classId?: string | null;
  accountLabel?: string | null;
  hideProgressLink?: boolean;
  onSignOut: () => void;
  onGenerateReport?: () => void;
  onProgress?: () => void;
  onReturnToHoot?: () => void;
  /** E.g. Practice with Apollo or Start over, shown in the mobile menu only. */
  mobileActions?: readonly MenuItem[];
}
export function AppMenu({ app, classId, accountLabel, hideProgressLink, onSignOut, onGenerateReport, onProgress, onReturnToHoot, mobileActions = [] }: AppMenuProps) {
  const { dark, toggle } = useTheme();
  const items: MenuItem[] = [{ id: "theme", label: dark ? "Light mode" : "Dark mode", icon: dark ? <Sun size={16} /> : <Moon size={16} />, onSelect: toggle }];
  if (app === "Hoot" && onGenerateReport) items.push({ id: "report", label: "Generate report", onSelect: onGenerateReport });
  if (app === "Apollo" && classId && !hideProgressLink && onProgress) items.push({ id: "progress", label: "My progress", onSelect: onProgress });
  if (app === "Apollo" && !APOLLO_ONLY && onReturnToHoot) items.push({ id: "hoot", label: "Return to Hoot", onSelect: onReturnToHoot });
  items.push(...mobileActions.map(item => ({ ...item, mobileOnly: true })));
  items.push({ id: "signout", label: `Sign out of ${accountLabel || "this account"}`, groupStart: true, onSelect: onSignOut });
  return <Menu label="Menu" trigger={<><span className="topbar__desktop">Menu</span><Ellipsis className="topbar__mobile" size={18} /></>} items={items} />;
}
