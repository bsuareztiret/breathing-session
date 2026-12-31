import {
  APNEA_ROUND,
  APNEA_SESSION,
  BreathingConfig,
  BreathingTimerState,
  RECOVERY_BREATH_TIME_MS,
  RECOVERY_TIME_MS,
  getWarmupSpeedMs,
} from "./types";

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function assertConfig(config: BreathingConfig) {
  if (!Number.isInteger(config.warmUpRep) || config.warmUpRep < 1 || config.warmUpRep > 100) {
    throw new Error("Le nombre de respirations doit être compris entre 1 et 100.");
  }
  if (config.warmUpSpeed !== "fast" && config.warmUpSpeed !== "slow") {
    throw new Error("Le rythme respiratoire est invalide.");
  }
}

export function createApneaSession(config: BreathingConfig, now = Date.now()): BreathingTimerState {
  assertConfig(config);
  const session: APNEA_SESSION = {
    id: createId(),
    sessionDate: new Date(now).toISOString(),
    sessionStatus: "in-progress",
    sessionConfig: { ...config },
    apneaSession: [],
    sessionTime: 0,
    version: 1,
  };

  return {
    phase: "ready",
    session,
    currentRound: 0,
    currentBreath: 0,
    isLastBreath: false,
    phaseStartedAt: null,
    phaseDurationMs: null,
    retentionStartedAt: null,
    pausedFromPhase: null,
    pausedRemainingMs: null,
  };
}

export function startRound(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase !== "ready" && state.phase !== "round-complete") return state;
  const speedMs = getWarmupSpeedMs(state.session.sessionConfig.warmUpSpeed);

  return {
    ...state,
    phase: "warm-up-in",
    currentRound: state.phase === "round-complete" ? state.currentRound + 1 : 1,
    currentBreath: 1,
    isLastBreath: state.session.sessionConfig.warmUpRep === 1,
    phaseStartedAt: now,
    phaseDurationMs: speedMs,
    retentionStartedAt: null,
    pausedFromPhase: null,
    pausedRemainingMs: null,
  };
}

/** Advances timed phases using scheduled boundaries, so delayed browser ticks do not accumulate drift. */
export function advanceTimer(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (
    state.phaseStartedAt === null ||
    state.phaseDurationMs === null ||
    state.phase === "paused" ||
    state.phase === "training" ||
    state.phase === "ready" ||
    state.phase === "round-complete" ||
    state.phase === "finished"
  ) {
    return state;
  }

  let next = state;
  for (let guard = 0; guard < 250; guard += 1) {
    if (next.phaseStartedAt === null || next.phaseDurationMs === null) break;
    const boundary = next.phaseStartedAt + next.phaseDurationMs;
    if (now < boundary) break;

    if (next.phase === "warm-up-in") {
      next = {
        ...next,
        phase: "warm-up-out",
        phaseStartedAt: boundary,
        phaseDurationMs: getWarmupSpeedMs(next.session.sessionConfig.warmUpSpeed),
      };
      continue;
    }

    if (next.phase === "warm-up-out") {
      if (next.currentBreath >= next.session.sessionConfig.warmUpRep) {
        next = {
          ...next,
          phase: "training",
          isLastBreath: false,
          phaseStartedAt: null,
          phaseDurationMs: null,
          retentionStartedAt: boundary,
        };
      } else {
        const nextBreath = next.currentBreath + 1;

        next = {
          ...next,
          phase: "warm-up-in",
          currentBreath: nextBreath,
          isLastBreath: nextBreath === next.session.sessionConfig.warmUpRep,
          phaseStartedAt: boundary,
          phaseDurationMs: getWarmupSpeedMs(next.session.sessionConfig.warmUpSpeed),
        };
      }
      continue;
    }

    if (next.phase === "recovery-inhale") {
      next = {
        ...next,
        phase: "recovery-hold",
        phaseStartedAt: boundary,
        phaseDurationMs: RECOVERY_TIME_MS,
      };
      continue;
    }

    if (next.phase === "recovery-hold") {
      const rounds = [...next.session.apneaSession];
      const lastRound = rounds[rounds.length - 1];
      if (lastRound) rounds[rounds.length - 1] = { ...lastRound, recoveryCompleted: true };
      next = {
        ...next,
        phase: "round-complete",
        phaseStartedAt: null,
        phaseDurationMs: null,
        session: { ...next.session, apneaSession: rounds },
      };
      break;
    }

    break;
  }
  return next;
}

export function pauseWarmup(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase !== "warm-up-in" && state.phase !== "warm-up-out") return state;
  if (state.phaseStartedAt === null || state.phaseDurationMs === null) return state;

  const remaining = Math.max(0, state.phaseStartedAt + state.phaseDurationMs - now);
  return {
    ...state,
    phase: "paused",
    pausedFromPhase: state.phase,
    pausedRemainingMs: remaining,
    phaseStartedAt: null,
    phaseDurationMs: null,
  };
}

export function resumeWarmup(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase !== "paused" || state.pausedFromPhase === null || state.pausedRemainingMs === null) return state;
  return {
    ...state,
    phase: state.pausedFromPhase,
    phaseStartedAt: now,
    phaseDurationMs: state.pausedRemainingMs,
    pausedFromPhase: null,
    pausedRemainingMs: null,
  };
}

export function finishTraining(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase !== "training" || state.retentionStartedAt === null) return state;

  const round: APNEA_ROUND = {
    id: createId(),
    relativeId: state.currentRound,
    warmUpRep: state.session.sessionConfig.warmUpRep,
    warmUpSpeed: state.session.sessionConfig.warmUpSpeed,
    trainingTime: Math.max(0, now - state.retentionStartedAt),
    trainingCompleted: true,
    recoveryBreathTimeMs: RECOVERY_BREATH_TIME_MS,
    recoveryTimeMs: RECOVERY_TIME_MS,
    recoveryCompleted: false,
    apneaSessionDate: new Date(now).toISOString(),
  };

  return {
    ...state,
    phase: "recovery-inhale",
    phaseStartedAt: now,
    phaseDurationMs: RECOVERY_BREATH_TIME_MS,
    retentionStartedAt: null,
    session: { ...state.session, apneaSession: [...state.session.apneaSession, round] },
  };
}

/** Allows the user to leave recovery early. It never forces the remaining phase. */
export function skipRecovery(state: BreathingTimerState): BreathingTimerState {
  if (state.phase !== "recovery-inhale" && state.phase !== "recovery-hold") return state;
  return { ...state, phase: "round-complete", phaseStartedAt: null, phaseDurationMs: null };
}

export function finishSession(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase !== "round-complete") return state;
  return {
    ...state,
    phase: "finished",
    phaseStartedAt: null,
    phaseDurationMs: null,
    session: {
      ...state.session,
      sessionStatus: "completed",
      sessionTime: Math.max(0, now - Date.parse(state.session.sessionDate)),
    },
  };
}

export function interruptSession(state: BreathingTimerState, now = Date.now()): BreathingTimerState {
  if (state.phase === "ready" || state.phase === "finished") return state;
  let rounds = state.session.apneaSession;

  // If the user leaves during a retention, keep the elapsed time but mark it as incomplete.
  if (state.phase === "training" && state.retentionStartedAt !== null) {
    const partialRound: APNEA_ROUND = {
      id: createId(),
      relativeId: state.currentRound,
      warmUpRep: state.session.sessionConfig.warmUpRep,
      warmUpSpeed: state.session.sessionConfig.warmUpSpeed,
      trainingTime: Math.max(0, now - state.retentionStartedAt),
      trainingCompleted: false,
      recoveryBreathTimeMs: RECOVERY_BREATH_TIME_MS,
      recoveryTimeMs: RECOVERY_TIME_MS,
      recoveryCompleted: false,
      apneaSessionDate: new Date(now).toISOString(),
    };
    rounds = [...rounds, partialRound];
  }

  return {
    ...state,
    phase: "finished",
    phaseStartedAt: null,
    phaseDurationMs: null,
    retentionStartedAt: null,
    session: {
      ...state.session,
      sessionStatus: "interrupted",
      apneaSession: rounds,
      sessionTime: Math.max(0, now - Date.parse(state.session.sessionDate)),
    },
  };
}
