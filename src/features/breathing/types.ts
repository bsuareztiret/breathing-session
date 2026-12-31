/**
 * Chronos Apnea domain types.
 * The old project called the guided breathing phase "warm-up" and the
 * breath retention phase "training". Those useful names are retained here.
 */

export const WARMUP_SLOW_SPEED = 3640;
export const WARMUP_FAST_SPEED = 2680;

export type WARMUP_SPEED = "slow" | "fast";
export type STEP = "warm-up" | "training" | "recovery";
export type SessionStatus = "in-progress" | "completed" | "interrupted";

export type BreathingPhase =
  | "ready"
  | "warm-up-in"
  | "warm-up-out"
  | "training"
  | "recovery-inhale"
  | "recovery-hold"
  | "round-complete"
  | "finished"
  | "paused";

export type BreathingConfig = {
  warmUpRep: number;
  warmUpSpeed: WARMUP_SPEED;
};

export type APNEA_ROUND = {
  id: string;
  relativeId: number;
  warmUpRep: number;
  warmUpSpeed: WARMUP_SPEED;
  trainingTime: number;
  trainingCompleted: boolean;
  recoveryBreathTimeMs: number;
  recoveryTimeMs: number;
  recoveryCompleted: boolean;
  apneaSessionDate: string;
};

export type APNEA_SESSION = {
  id: string;
  sessionDate: string;
  sessionStatus: SessionStatus;
  sessionConfig: BreathingConfig;
  apneaSession: APNEA_ROUND[];
  sessionTime: number;
  version: 1;
};

export type BreathingTimerState = {
  phase: BreathingPhase;
  session: APNEA_SESSION;
  currentRound: number;
  currentBreath: number;
  isLastBreath: boolean;
  phaseStartedAt: number | null;
  phaseDurationMs: number | null;
  retentionStartedAt: number | null;
  pausedFromPhase: "warm-up-in" | "warm-up-out" | null;
  pausedRemainingMs: number | null;
};

export type ExportFile = {
  app: "breathing-session";
  schemaVersion: 1;
  exportedAt: string;
  sessions: APNEA_SESSION[];
};

export const RECOVERY_BREATH_TIME_MS = 3000;
export const RECOVERY_TIME_MS = 15000;

export const getWarmupSpeedMs = (speed: WARMUP_SPEED): number =>
  speed === "fast" ? WARMUP_FAST_SPEED : WARMUP_SLOW_SPEED;
