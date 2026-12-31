import { APNEA_SESSION } from "./types";

type LegacyApneaRound = {
  id: string;
  sessionId: string;
  relativeId: number;
  sessionType?: string;
  warmUpRep: number;
  warmUpSpeed: "fast" | "slow";
  recoveryBreathTime: number;
  trainingTime: number;
  recoveryTime: number;
  apneaSessionDate: string | Date;
  version?: number;
};

/** Converts the old flat APNEA_SESSION[] export (one object per round) into grouped sessions. */
export function migrateLegacyExport(value: unknown): APNEA_SESSION[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((item) => item && typeof item === "object" && "sessionId" in item && "relativeId" in item && "trainingTime" in item)) {
    return null;
  }

  const groups = new Map<string, LegacyApneaRound[]>();
  const legacyRows = value.filter((raw) => {
    if (!raw || typeof raw !== "object") return true;
    const item = raw as Partial<LegacyApneaRound>;
    // The old store sometimes exported its empty initial placeholder.
    return !(item.id === "" && item.sessionId === "" && item.relativeId === 0);
  });

  for (const raw of legacyRows) {
    const item = raw as LegacyApneaRound;
    if (
      typeof item.id !== "string" || typeof item.sessionId !== "string" ||
      !Number.isInteger(item.relativeId) || typeof item.warmUpRep !== "number" ||
      (item.warmUpSpeed !== "fast" && item.warmUpSpeed !== "slow") ||
      typeof item.trainingTime !== "number" || typeof item.recoveryBreathTime !== "number" ||
      typeof item.recoveryTime !== "number"
    ) throw new Error("Une entrée de l'ancien historique est invalide.");
    const group = groups.get(item.sessionId) ?? [];
    group.push(item);
    groups.set(item.sessionId, group);
  }

  return Array.from(groups.entries()).map(([sessionId, entries]) => {
    const ordered = [...entries].sort((a, b) => a.relativeId - b.relativeId);
    const first = ordered[0];
    const getDateMs = (value: string | Date) => value instanceof Date ? value.getTime() : Date.parse(value);
    const dates = ordered.map((entry) => getDateMs(entry.apneaSessionDate)).filter(Number.isFinite);
    const sessionDate = new Date(dates.length ? Math.min(...dates) : Date.now()).toISOString();
    const rounds = ordered.map((entry) => {
      const roundDateMs = getDateMs(entry.apneaSessionDate);
      return {
        id: entry.id,
        relativeId: entry.relativeId,
        warmUpRep: entry.warmUpRep,
        warmUpSpeed: entry.warmUpSpeed,
        trainingTime: Math.max(0, entry.trainingTime),
        trainingCompleted: entry.trainingTime > 0,
        recoveryBreathTimeMs: Math.max(0, entry.recoveryBreathTime) * 1000,
        recoveryTimeMs: Math.max(0, entry.recoveryTime) * 1000,
        recoveryCompleted: true,
        apneaSessionDate: Number.isFinite(roundDateMs) ? new Date(roundDateMs).toISOString() : sessionDate,
      };
    });
    const perRoundGuidedMs = first.warmUpRep * 2 * (first.warmUpSpeed === "fast" ? 2680 : 3640);
    const totalTime = rounds.reduce(
      (sum, round) => sum + round.trainingTime + perRoundGuidedMs + round.recoveryBreathTimeMs + round.recoveryTimeMs,
      0,
    );

    return {
      id: sessionId || `legacy-${first.id}`,
      sessionDate,
      sessionStatus: "completed" as const,
      sessionConfig: { warmUpRep: first.warmUpRep, warmUpSpeed: first.warmUpSpeed },
      apneaSession: rounds,
      sessionTime: totalTime,
      version: 1 as const,
    };
  });
}
