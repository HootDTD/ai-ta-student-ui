import { Suspense } from "react";
import type { Viewport } from "next";

import ApolloPageClient from "./ApolloPageClient";
import { TopBar } from "@/components/shell/TopBar";

// On a phone the keyboard shrinks the layout instead of covering the composer.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

// The fallback keeps the page frame (same shell, same top bar height and
// wordmark position) so a route change into Apollo never shows a blank page
// or a stray unstyled line; the client's own loading line takes over.
export default function ApolloPage() {
  return (
    <Suspense
      fallback={
        <div className="shell apollo-session">
          <div className="main apollo-main">
            <TopBar brand="Apollo">{null}</TopBar>
            <div className="scroller apollo-main__body" aria-busy="true" />
          </div>
        </div>
      }
    >
      <ApolloPageClient />
    </Suspense>
  );
}
