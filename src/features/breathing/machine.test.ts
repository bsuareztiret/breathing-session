import { describe, expect, it } from "vitest";
import {
  advanceTimer,
  createApneaSession,
  finishSession,
  finishTraining,
  interruptSession,
  pauseWarmup,
  resumeWarmup,
  startRound,
} from "./machine";
import { migrateLegacyExport } from "./migration";

describe("Breathing Session timer machine", () => {
  it("uses the historical fast rhythm and enters retention after the selected breaths", () => {
    let state = createApneaSession({ warmUpRep: 1, warmUpSpeed: "fast" }, 1_000);
    state = startRound(state, 1_000);
    state = advanceTimer(state, 3_680);
    expect(state.phase).toBe("warm-up-out");
    state = advanceTimer(state, 6_360);
    expect(state.phase).toBe("training");
    expect(state.retentionStartedAt).toBe(6_360);
  });

  it("pauses and resumes guided breathing without pausing retention", () => {
    let state = createApneaSession({ warmUpRep: 1, warmUpSpeed: "slow" }, 0);
    state = startRound(state, 0);
    state = pauseWarmup(state, 1_000);
    expect(state.phase).toBe("paused");
    state = resumeWarmup(state, 5_000);
    expect(state.phase).toBe("warm-up-in");
    expect(state.phaseDurationMs).toBe(2_640);
    state = advanceTimer(state, 7_640);
    state = advanceTimer(state, 11_280);
    expect(state.phase).toBe("training");
    expect(pauseWarmup(state, 12_000)).toBe(state);
  });

  it("records a completed retention and advances through recovery", () => {
    let state = createApneaSession({ warmUpRep: 1, warmUpSpeed: "fast" }, 0);
    state = startRound(state, 0);
    state = advanceTimer(state, 2_680);
    state = advanceTimer(state, 5_360);
    state = finishTraining(state, 95_360);
    expect(state.phase).toBe("recovery-inhale");
    expect(state.session.apneaSession[0].trainingTime).toBe(90_000);
    state = advanceTimer(state, 98_360);
    expect(state.phase).toBe("recovery-hold");
    state = advanceTimer(state, 113_360);
    expect(state.phase).toBe("round-complete");
    expect(state.session.apneaSession[0].recoveryCompleted).toBe(true);
    state = finishSession(state, 114_000);
    expect(state.session.sessionStatus).toBe("completed");
  });

  it("keeps an interrupted retention but excludes it from completed best times", () => {
    let state = createApneaSession({ warmUpRep: 1, warmUpSpeed: "fast" }, 0);
    state = startRound(state, 0);
    state = advanceTimer(state, 2_680);
    state = advanceTimer(state, 5_360);
    state = interruptSession(state, 35_360);
    expect(state.session.sessionStatus).toBe("interrupted");
    expect(state.session.apneaSession[0].trainingTime).toBe(30_000);
    expect(state.session.apneaSession[0].trainingCompleted).toBe(false);
  });

  it("migrates the former flat JSON history into grouped sessions", () => {
    const oldExport = [
      { id: "round-1", sessionId: "old-session", relativeId: 1, warmUpRep: 20, warmUpSpeed: "slow", recoveryBreathTime: 3, trainingTime: 90_000, recoveryTime: 15, apneaSessionDate: "2022-10-31T12:00:00.000Z" },
      { id: "round-2", sessionId: "old-session", relativeId: 2, warmUpRep: 20, warmUpSpeed: "slow", recoveryBreathTime: 3, trainingTime: 105_000, recoveryTime: 15, apneaSessionDate: "2022-10-31T12:05:00.000Z" },
    ];
    const migrated = migrateLegacyExport(oldExport);
    expect(migrated).toHaveLength(1);
    expect(migrated?.[0].apneaSession).toHaveLength(2);
    expect(migrated?.[0].apneaSession[1].trainingTime).toBe(105_000);
  });
});
