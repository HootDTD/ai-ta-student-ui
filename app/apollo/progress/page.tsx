import { Suspense } from "react";

import ProgressClient from "./ProgressClient";
import { TopBar } from "@/components/shell/TopBar";
import { WaitLine } from "@/components/wait/WaitLine";

// The fallback is the real page frame (top bar + column) so the route change
// keeps the chrome still and the loading line sits where the content will.
export default function ApolloProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="apollo-progress-shell">
          <TopBar brand="Apollo">{null}</TopBar>
          <main className="scroller">
            <div className="folio apollo-progress">
              <WaitLine text="Loading progress…" />
            </div>
          </main>
        </div>
      }
    >
      <ProgressClient />
    </Suspense>
  );
}
