"use client";

// Chrome shared by every Apollo page: a thin wrapper over the shared
// components/shell/TopBar (DESIGN.md 4.1). The theme initialiser lives in the
// layout's ThemeScript and the toggle in AppMenu's useTheme, so this file no
// longer touches localStorage or the <html> class itself.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, PanelLeft } from "lucide-react";

import { TopBar } from "@/components/shell/TopBar";
import { ClassSwitcher } from "@/components/shell/ClassSwitcher";
import { AppMenu } from "@/components/shell/AppMenu";
import { RunningHead } from "@/components/shell/RunningHead";
import type { MenuItem } from "@/components/ui/Menu";
import { listMyClasses, type ApolloClassOption } from "@/lib/apollo/api";
import { clearStoredSession, loadStoredSession } from "@/app/lib/auth";

interface Props {
  classId?: number | null;
  onBack?: () => void;
  backLabel?: string;
  // Present only on the browse page: shows / hides its sidebar (in-layout column or sheet).
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
  // Browse: courses are switched from the sidebar, so the top bar carries no class switcher.
  hideClassSwitcher?: boolean;
  hideProgressLink?: boolean;
  // Visible action(s) in the right cluster (e.g. session's "Start over"),
  // shown as real buttons rather than buried in the overflow menu.
  actions?: React.ReactNode;
  // Kept for the callers that still pass it; the shared .folio sets one
  // width everywhere now (DESIGN.md 5.4: no top-bar width jump).
  maxWidthClassName?: string;
  // Additive (session view): the running head text (concept · difficulty).
  // When set it replaces the wordmark and hosts the coverage celebrations.
  runningHead?: string;
  // Additive: actions that move into the menu under 680px.
  mobileActions?: readonly MenuItem[];
}

export default function ApolloTopBar({
  classId,
  onBack,
  backLabel = "Back",
  onToggleSidebar,
  sidebarOpen,
  hideClassSwitcher,
  hideProgressLink,
  actions,
  runningHead,
  mobileActions,
}: Props) {
  const router = useRouter();
  const [accountLabel, setAccountLabel] = useState("this account");

  useEffect(() => {
    const session = loadStoredSession();
    setAccountLabel(session?.user_email || session?.user_id || "this account");
  }, []);

  // Signing out lands on `/`, which serves the sign-in card even under
  // APOLLO_ONLY (only signed-in users get redirected back to Apollo).
  const handleSignOut = () => {
    clearStoredSession();
    router.push("/");
  };

  // Class switcher: fetched independently of the `classId` prop (which is
  // only ever the *current* course) so it still renders on the "no class in
  // URL" error screens and lets the student fix that themselves.
  const [classes, setClasses] = useState<ApolloClassOption[]>([]);
  const [classesLoaded, setClassesLoaded] = useState(false);

  const showSwitcher = runningHead === undefined && !hideClassSwitcher;
  useEffect(() => {
    if (!showSwitcher) return;
    listMyClasses()
      .then(setClasses)
      .catch(() => setClasses([]))
      .finally(() => setClassesLoaded(true));
  }, [showSwitcher]);

  const leading = (
    <>
      {onToggleSidebar && (
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
          aria-expanded={sidebarOpen ?? false}
        >
          <PanelLeft size={18} aria-hidden="true" />
        </button>
      )}
      {onBack && (
        <button
          type="button"
          className="t-nav apollo-topbar__back"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span className="topbar__desktop">Problems</span>
        </button>
      )}
    </>
  );

  return (
    <TopBar
      brand={runningHead === undefined ? "Apollo" : undefined}
      leading={leading}
      runningHead={runningHead !== undefined ? <RunningHead text={runningHead} /> : undefined}
    >
      {showSwitcher && (
        <ClassSwitcher
          classes={classes.map((c) => ({ id: String(c.id), name: c.name }))}
          classId={classId != null ? String(classId) : null}
          loading={!classesLoaded}
          onSelect={(id) => {
            if (Number(id) !== classId) router.push(`/apollo?class=${id}`);
          }}
        />
      )}
      {actions}
      <AppMenu
        app="Apollo"
        classId={classId ? String(classId) : null}
        accountLabel={accountLabel}
        hideProgressLink={hideProgressLink}
        onSignOut={handleSignOut}
        onProgress={() => {
          if (classId) router.push(`/apollo/progress?class=${classId}`);
        }}
        onReturnToHoot={() => router.push("/")}
        mobileActions={mobileActions}
      />
    </TopBar>
  );
}
