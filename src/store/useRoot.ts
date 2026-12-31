"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  APNEA_SESSION,
  BreathingConfig,
  BreathingTimerState,
  ExportFile,
} from "@/features/breathing/types";
import { migrateLegacyExport } from "@/features/breathing/migration";
import {
  advanceTimer,
  createApneaSession,
  finishSession as finishSessionMachine,
  finishTraining,
  interruptSession as interruptSessionMachine,
  pauseWarmup,
  resumeWarmup,
  skipRecovery,
  startRound,
} from "@/features/breathing/machine";

type BreathingStore = {
  sessions: APNEA_SESSION[];
  settings: BreathingConfig;
  safetyAcknowledged: boolean;
  current: BreathingTimerState | null;
  setSettings: (settings: BreathingConfig) => void;
  acknowledgeSafety: () => void;
  startSession: (config: BreathingConfig) => void;
  tick: (now?: number) => void;
  pauseWarmup: () => void;
  resumeWarmup: () => void;
  finishTraining: () => void;
  skipRecovery: () => void;
  startNextRound: () => void;
  finishSession: () => void;
  interruptSession: () => void;
  deleteSession: (id: string) => void;
  importSessions: (sessions: APNEA_SESSION[]) => number;
  clearHistory: () => void;
  clearCurrent: () => void;
};

type PersistedBreathingState = Pick<BreathingStore, "sessions" | "settings" | "safetyAcknowledged">;

const defaultSettings: BreathingConfig = { warmUpRep: 30, warmUpSpeed: "slow" };

function isApneaSession(value: unknown): value is APNEA_SESSION {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<APNEA_SESSION>;
  const config = session.sessionConfig;
  const rounds = session.apneaSession;
  if (
    typeof session.id !== "string" ||
    typeof session.sessionDate !== "string" || !Number.isFinite(Date.parse(session.sessionDate)) ||
    (session.sessionStatus !== "completed" && session.sessionStatus !== "interrupted") ||
    !config || !Number.isInteger(config.warmUpRep) || config.warmUpRep < 1 || config.warmUpRep > 100 ||
    (config.warmUpSpeed !== "fast" && config.warmUpSpeed !== "slow") ||
    !Array.isArray(rounds) ||
    typeof session.sessionTime !== "number" || !Number.isFinite(session.sessionTime) || session.sessionTime < 0 ||
    session.version !== 1
  ) return false;

  return rounds.every((round) =>
    !!round && typeof round.id === "string" && Number.isInteger(round.relativeId) &&
    typeof round.trainingTime === "number" && Number.isFinite(round.trainingTime) && round.trainingTime >= 0 &&
    typeof round.trainingCompleted === "boolean" &&
    typeof round.recoveryBreathTimeMs === "number" && Number.isFinite(round.recoveryBreathTimeMs) &&
    typeof round.recoveryTimeMs === "number" && Number.isFinite(round.recoveryTimeMs) &&
    typeof round.recoveryCompleted === "boolean" &&
    typeof round.apneaSessionDate === "string" && Number.isFinite(Date.parse(round.apneaSessionDate))
  );
}

function upsertSession(sessions: APNEA_SESSION[], session: APNEA_SESSION) {
  return [session, ...sessions.filter((item) => item.id !== session.id)].sort(
    (a, b) => Date.parse(b.sessionDate) - Date.parse(a.sessionDate),
  );
}

export const useRootStore = create<BreathingStore>()(
  persist(
    (set, get) => ({
      sessions: [],
      settings: defaultSettings,
      safetyAcknowledged: false,
      current: null,

      setSettings: (settings) => set({ settings }),
      acknowledgeSafety: () => set({ safetyAcknowledged: true }),

      startSession: (config) => {
        const initial = createApneaSession(config);
        set({ current: startRound(initial) });
      },

      tick: (now) => {
        const current = get().current;
        if (!current) return;
        const next = advanceTimer(current, now);
        if (next !== current) set({ current: next });
      },

      pauseWarmup: () => {
        const current = get().current;
        if (current) {
          const upToDate = advanceTimer(current);
          set({ current: pauseWarmup(upToDate) });
        }
      },

      resumeWarmup: () => {
        const current = get().current;
        if (current) set({ current: resumeWarmup(current) });
      },

      finishTraining: () => {
        const current = get().current;
        if (current) set({ current: finishTraining(current) });
      },

      skipRecovery: () => {
        const current = get().current;
        if (current) set({ current: skipRecovery(current) });
      },

      startNextRound: () => {
        const current = get().current;
        if (current) set({ current: startRound(current) });
      },

      finishSession: () => {
        const current = get().current;
        if (!current) return;
        const finished = finishSessionMachine(current);
        if (finished === current) return;
        set((state) => ({
          current: finished,
          sessions: upsertSession(state.sessions, finished.session),
        }));
      },

      interruptSession: () => {
        const current = get().current;
        if (!current) return;
        const interrupted = interruptSessionMachine(current);
        if (interrupted === current) return;
        set((state) => ({
          current: interrupted,
          sessions: upsertSession(state.sessions, interrupted.session),
        }));
      },

      deleteSession: (id) => set((state) => ({ sessions: state.sessions.filter((item) => item.id !== id) })),

      importSessions: (incoming) => {
        const valid = incoming.filter(isApneaSession);
        set((state) => {
          const byId = new Map(state.sessions.map((session) => [session.id, session]));
          for (const session of valid) byId.set(session.id, session);
          return {
            sessions: Array.from(byId.values()).sort(
              (a, b) => Date.parse(b.sessionDate) - Date.parse(a.sessionDate),
            ),
          };
        });
        return valid.length;
      },

      clearHistory: () => set({ sessions: [] }),
      clearCurrent: () => set({ current: null }),
    }),
    {
      name: "breathing-session:root:v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state): PersistedBreathingState => ({
        sessions: state.sessions,
        settings: state.settings,
        safetyAcknowledged: state.safetyAcknowledged,
      }),
    },
  ),
);

export function parseExportFile(text: string): APNEA_SESSION[] {
  const parsed: unknown = JSON.parse(text);
  if (Array.isArray(parsed)) {
    const migrated = migrateLegacyExport(parsed);
    if (migrated) return migrated;
    throw new Error("Ancien export Chronos Apnea invalide.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Fichier JSON invalide.");
  const file = parsed as Partial<ExportFile>;
  if (file.app !== "breathing-session" || file.schemaVersion !== 1 || !Array.isArray(file.sessions)) {
    throw new Error("Ce fichier n'est pas un export Chronos Apnea reconnu.");
  }
  if (!file.sessions.every(isApneaSession)) throw new Error("Le fichier contient une ou plusieurs sessions invalides.");
  return file.sessions;
}

export function createExportFile(sessions: APNEA_SESSION[]): ExportFile {
  return {
    app: "breathing-session",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    sessions,
  };
}

export type { BreathingStore };
