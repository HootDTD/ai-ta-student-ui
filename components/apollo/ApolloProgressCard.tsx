"use client";

import type { StudentProgress } from "@/lib/apollo/api";
import { Meter } from "@/components/ui/Meter";
import { WaitLine } from "@/components/wait/WaitLine";

// Tier thresholds mirror apollo/overseer/xp.py::LEVEL_TIERS. If you change
// one, change both — drift here silently miscomputes the progress bar.
const TIERS: ReadonlyArray<{ threshold: number; title: string }> = [
  { threshold: 0,    title: "Apollo Apprentice" },
  { threshold: 300,  title: "Apollo Adept" },
  { threshold: 800,  title: "Apollo Scholar" },
  { threshold: 1600, title: "Apollo Sage" },
  { threshold: 3000, title: "Apollo Archon" },
];

interface Props {
  progress: StudentProgress | null;
}

function formatXp(n: number): string {
  return n.toLocaleString();
}

export default function ApolloProgressCard({ progress }: Props) {
  if (!progress) {
    return (
      <section
        className="apollo-progress-card"
        data-level={1}
        data-loading="true"
        aria-label="Loading your Apollo progress"
      >
        <WaitLine text="Loading progress…" />
      </section>
    );
  }

  const level = progress.level;
  const currentTierThreshold = TIERS[level - 1]?.threshold ?? 0;
  const nextTier = TIERS[level]; // undefined at max level
  const isMax = nextTier == null;

  const percentFilled = isMax
    ? 100
    : Math.max(
        0,
        Math.min(
          100,
          ((progress.xp_total - currentTierThreshold) /
            (nextTier.threshold - currentTierThreshold)) *
            100,
        ),
      );

  const xpToNext = isMax
    ? 0
    : Math.max(0, nextTier.threshold - progress.xp_total);

  return (
    <section
      className="apollo-progress-card"
      data-level={level}
      data-max={isMax ? "true" : "false"}
      aria-label={`${progress.title}, level ${level}, ${progress.xp_total} experience points`}
    >
      <div className="apollo-progress-card__figure">
        <span className="t-figure">{progress.title}</span>
        <span className="t-small">
          Level {level}
          {isMax && " · Max"}
        </span>
      </div>

      <div className="apollo-progress-card__figure">
        <span className="t-figure">{formatXp(progress.xp_total)} XP</span>
        <span className="t-small">
          {isMax
            ? "Highest tier reached"
            : `${formatXp(xpToNext)} to ${nextTier.title}`}
        </span>
        {/* XP progress is allowed to carry a quantity (not a grade). */}
        <div className="apollo-progress-card__bar">
          <Meter
            value={Math.round(percentFilled)}
            max={100}
            label={isMax ? "Highest tier reached" : `Progress to ${nextTier.title}`}
          />
        </div>
      </div>
    </section>
  );
}
